import assert from 'node:assert/strict'
import * as THREE from 'three'
import { STAGES, withEnvironment, route, crossesGate, terrainHeight } from '../lib/rally/stages'
import { VEHICLES, starterVehicleIds } from '../lib/rally/vehicles'
import { RallyWorld } from '../lib/rally/world'
import { RallyCamera, CAMERAS } from '../lib/rally/camera'
import { buildCar, disposeObject, VehicleMotion } from '../lib/rally/car-model'
import { createState, stepPhysics, needsRecovery, FixedClock, STEP } from '../lib/rally/physics'
import { loadSave, writeSave, defaultSettings } from '../lib/rally/save'
import { RallyEffects } from '../lib/rally/effects'
import { createAtmosphere } from '../lib/rally/atmosphere'

let environments=0,drives=0,worlds=0
for(const stage of STAGES){
  for(const weather of ['stage','clear','cloudy','rain','heavy-rain','mist','dust'] as const)for(const timeOfDay of ['stage','morning','noon','sunset','night'] as const){
    const resolved=withEnvironment(stage,{weather,timeOfDay})
    assert.deepEqual(withEnvironment(resolved,{weather,timeOfDay}),resolved,'Resolving atmosphere twice must be stable')
    if(weather!=='stage')assert.equal(resolved.weather,weather==='heavy-rain'?'HEAVY_RAIN':weather.toUpperCase())
    if(timeOfDay!=='stage')assert.equal(resolved.timeOfDay,timeOfDay)
    assert.equal(resolved.rain,resolved.weather==='RAIN'||resolved.weather==='HEAVY_RAIN');environments++
  }
  for(const high of [false,true]){
    const resolved=withEnvironment(stage,{weather:'stage',timeOfDay:'stage'}),world=new RallyWorld(resolved,high)
    world.update(0,0,0,.016,0)
    let vertices=0
    world.group.traverse(object=>{if(object instanceof THREE.Mesh){const p=object.geometry.attributes.position;vertices+=p.count;for(let i=0;i<p.array.length;i++)assert(Number.isFinite(p.array[i]));if(object instanceof THREE.InstancedMesh)assert([...object.instanceMatrix.array].every(Number.isFinite))}})
    assert(vertices<100000,'Stage geometry exceeds mobile budget');assert(world.obstacles.length>0)
    disposeObject(world.group);worlds++
  }
  for(const vehicle of VEHICLES){
    let state=createState(stage)
    for(let step=0;step<1200;step++){
      stepPhysics(state,{throttle:step<700?1:0,brake:step>=700?1:0,steer:Math.sin(step*.008)*.3,handbrake:step>400&&step<500},stage,vehicle,[])
      if(needsRecovery(state,stage))state=createState(stage)
      assert(Object.values(state).filter(v=>typeof v==='number').every(Number.isFinite))
      assert(state.condition>=15&&state.condition<=100)
    }
    drives++
    for(const mode of CAMERAS){const camera=new THREE.PerspectiveCamera(),rig=new RallyCamera(camera,mode);rig.update(state,stage,[],1/60,false,true);rig.update(state,stage,[],1/60,false);assert(camera.position.y>=terrainHeight(stage,camera.position.x,camera.position.z));assert(camera.projectionMatrix.elements.every(Number.isFinite));const forward=new THREE.Vector3();camera.getWorldDirection(forward);assert(forward.dot(new THREE.Vector3(-Math.sin(state.heading),0,-Math.cos(state.heading)))>0,'Camera must face forward')}
  }
  for(let i=0;i<stage.gates.length;i++){
    const d=stage.gates[i],r=route(stage,d)
    assert(crossesGate(stage,i,{x:r.x,y:r.y,z:-d+1},{x:r.x,y:r.y,z:-d-1}))
    assert(!crossesGate(stage,i,{x:r.x+50,y:r.y,z:-d+1},{x:r.x+50,y:r.y,z:-d-1}))
  }
}
// Drive every authored route through all six gates with a conservative test driver.
for(const stage of STAGES){
  const state=createState(stage),world=new RallyWorld(stage,false);let checkpoint=0
  for(let tick=0;tick<120*220&&checkpoint<stage.gates.length;tick++){
    const before={x:state.x,y:state.y,z:state.z},ahead=route(stage,-state.z+12),desired=-Math.atan2(ahead.x-state.x,12)
    const angle=Math.atan2(Math.sin(desired-state.heading),Math.cos(desired-state.heading))
    stepPhysics(state,{throttle:state.speed<14?1:0,brake:state.speed>16?1:0,steer:Math.max(-1,Math.min(1,-angle*3)),handbrake:false},stage,VEHICLES[0],world.query(state.z))
    if(crossesGate(stage,checkpoint,before,state))checkpoint++
  }
  assert.equal(checkpoint,stage.gates.length,stage.name+' must remain driveable through every gate');disposeObject(world.group)
}
for(const vehicle of VEHICLES){const model=buildCar(vehicle,'#d63d30');assert.equal(model.wheels.length,4);assert.equal(model.spinners.length,4);assert(model.wheels.every((w,i)=>model.spinners[i].parent===w));disposeObject(model.car)}
for(const weather of ['clear','cloudy','rain','heavy-rain','mist','dust'] as const){const stage=withEnvironment(STAGES[0],{weather,timeOfDay:'night'}),effects=new RallyEffects(stage,false),state=createState(stage);state.speed=25;state.slip=2;for(let i=0;i<300;i++)effects.update(state,1/60,true);effects.reset();disposeObject(effects.group);disposeObject(createAtmosphere(stage).sky)}
const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)},configurable:true})
storage.set('odyssey-rally-v1','broken json');assert.equal(loadSave().unlockedVehicles.length,starterVehicleIds().length)
const save=loadSave();save.settings={...defaultSettings,timeOfDay:'sunset',weather:'heavy-rain',camera:'far',reducedMotion:true};save.credits=725;save.completedStages=['alpine-pass'];save.activeRun={stageId:'alpine-pass',time:18,checkpoint:2,condition:90};assert(writeSave(save));assert.deepEqual(loadSave(),save)
const clock=new FixedClock();let steps=0;clock.advance(.1,()=>steps++);assert(steps>=11&&steps<=12);clock.reset();assert.equal(clock.advance(0,()=>{}),0)
assert.equal(clock.advance(STEP,()=>clock.reset()),0,'Recovery inside a simulation step must not produce negative interpolation')
// Render-only motion must remain bounded, frame-rate stable, and never mutate physics.
const settled:THREE.Vector3[]=[]
for(const fps of [30,60,120]){
  const motion=new VehicleMotion(),state=createState(STAGES[0]);motion.update(state,0,1,true)
  for(let i=1;i<=fps*4;i++){
    const t=i/fps;state.speed=Math.min(24,t*8);state.heading=t*.15
    const before=JSON.stringify(state);motion.update(state,1/fps,1)
    assert.equal(JSON.stringify(state),before);assert(motion.offset.toArray().every(Number.isFinite));assert(motion.offset.length()<.25)
  }
  settled.push(motion.offset.clone())
  state.grounded=false;state.vy=-8;motion.update(state,1/fps,1);state.grounded=true;state.vy=0;state.impact=.5;motion.update(state,1/fps,1)
  assert(motion.offset.y<.04,'Landing compresses the suspension')
  state.impact=0;for(let i=0;i<fps*3;i++)motion.update(state,1/fps,1)
  assert(motion.offset.length()<.005,'Body settles after landing')
}
assert(settled[0].distanceTo(settled[2])<.005,'Visual response should not depend on frame rate')
const flat={...STAGES[0],jumps:[],knots:[[0,0,0,13],[1200,0,0,13]] as const},pose=createState(flat),testCamera=new THREE.PerspectiveCamera(),rig=new RallyCamera(testCamera)
rig.update(pose,flat,[],1/60,false,true);const slowDistance=testCamera.position.z
pose.speed=45;for(let i=0;i<240;i++)rig.update(pose,flat,[],1/60,false)
assert(testCamera.position.z>slowDistance+1.5);assert(testCamera.fov>62&&testCamera.fov<=68)
const blocker={x:0,z:4,y:0,radius:1,height:20}
rig.update(pose,flat,[blocker],1/60,false)
assert(testCamera.position.z<2.45,'Camera boom stops before an obstructing cliff')
for(const mode of CAMERAS){const before=testCamera.position.clone();rig.mode=mode;rig.update(pose,flat,[],1/60,false);assert(testCamera.position.distanceTo(before)<5,'Mode transitions must not teleport');assert(testCamera.position.y>=terrainHeight(flat,testCamera.position.x,testCamera.position.z)+.79)}
console.log(`PASS: ${environments} atmosphere combinations, ${worlds} world builds, ${drives} driving simulations, 200 camera checks, 60 gates, roster car models, particle pools, save round-trip, ten full-route drives.`)
console.log('PASS: frame-rate independent body motion, landing recovery, unchanged physics state, speed-aware FOV/distance, obstacle clearance and camera transitions.')
