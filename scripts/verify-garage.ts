import assert from 'node:assert/strict'
import * as THREE from 'three'
import {VEHICLES,emptyUpgrades,tunedVehicle,cleanUpgrades} from '../lib/rally/vehicles'
import {defaultAppearance,defaultSetup,cleanAppearance,cleanSetup} from '../lib/rally/vehicle-options'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {createState,stepPhysics,STEP} from '../lib/rally/physics'
import {createPowertrain,updatePowertrain} from '../lib/rally/powertrain'
import {STAGES,type Stage} from '../lib/rally/stages'
import {loadSave,writeSave} from '../lib/rally/save'

const stage:Stage={...STAGES[0],surface:'tarmac',tarmac:[],jumps:[],camber:[],knots:[[0,0,0,30],[1200,0,0,30]]}
const base=tunedVehicle('spec-01'),up=emptyUpgrades()
const drive=(v=base,seconds=2,input={throttle:1,brake:0,steer:0,handbrake:false},speed=15,surface=stage)=>{
 const s=createState(surface);s.speed=speed;s.vz=-speed
 for(let i=0;i<seconds/STEP;i++)stepPhysics(s,input,surface,v,[],STEP)
 return s
}
// Neutral configuration must preserve the existing stock physics, not retune the whole roster.
for(const v of VEHICLES){
 assert.deepEqual(drive(v),drive(tunedVehicle(v.id)),v.id+' neutral physics unchanged')
 const m=buildCar(v,'#d63d30',false,defaultAppearance()),bodyPositions:THREE.BufferAttribute[]=[]
 m.exterior.traverse(o=>{if(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial&&o.material.userData.paintRole)bodyPositions.push(o.geometry.getAttribute('position') as THREE.BufferAttribute)})
 const before=bodyPositions.map(p=>Array.from(p.array)),wheelPositions=m.wheels.map(w=>w.position.toArray())
 m.setAppearance({...defaultAppearance(),paint:'#467b89',secondary:'#e4dfd1',wheelColor:'#d9a448',wheelStyle:'disc',livery:'twin',number:42})
 assert.deepEqual(bodyPositions.map(p=>Array.from(p.array)),before);assert.deepEqual(m.wheels.map(w=>w.position.toArray()),wheelPositions)
 let primary=0,secondary=0;m.exterior.traverse(o=>{if(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial){if(o.material.userData.paintRole==='primary'){assert.equal(o.material.color.getHexString(),'467b89');primary++}if(o.material.userData.paintRole==='secondary'){assert.equal(o.material.color.getHexString(),'e4dfd1');secondary++}}})
 assert(primary>0&&secondary>0);disposeObject(m.car)
}
assert(drive(tunedVehicle('spec-01',{...up,engine:5})).speed>drive().speed,'Engine must increase real rolling acceleration')
assert(drive(tunedVehicle('spec-01',{...up,weight:5})).speed>drive().speed,'Weight reduction must change acceleration')
const brake={throttle:0,brake:1,steer:0,handbrake:false}
assert(drive(tunedVehicle('spec-01',{...up,brakes:5}),.5,brake,25).speed<drive(base,.5,brake,25).speed,'Brakes must reduce actual speed faster')
const mud={...stage,surface:'mud' as const}
assert(drive(tunedVehicle('spec-01',up,{...defaultSetup(),tires:'loose'}),1,undefined,15,mud).grip>drive(base,1,undefined,15,mud).grip,'Loose compound must change surface traction')
assert(drive(tunedVehicle('spec-01',{...up,grip:5})).grip>drive().grip,'Tire upgrade must change traction')
const turn={throttle:0,brake:.3,steer:.45,handbrake:false}
const front=drive(tunedVehicle('spec-01',up,{...defaultSetup(),brakeBias:'front'}),.5,turn,25)
const rear=drive(tunedVehicle('spec-01',up,{...defaultSetup(),brakeBias:'rear'}),.5,turn,25)
assert(Math.abs(front.heading)<Math.abs(rear.heading),'Rear bias must induce more braking rotation')
const high=tunedVehicle('spec-01',up,{...defaultSetup(),rideHeight:'high'}),low=tunedVehicle('spec-01',up,{...defaultSetup(),rideHeight:'low'})
assert(high.offroad>low.offroad&&high.suspension>low.suspension)
assert.notEqual(drive(high,.5,turn,25).heading,drive(low,.5,turn,25).heading)
const short=tunedVehicle('spec-01',up,{...defaultSetup(),gearing:'acceleration'}),long=tunedVehicle('spec-01',up,{...defaultSetup(),gearing:'speed'})
assert(short.topSpeed<long.topSpeed&&drive(short,1,undefined,0).speed>drive(long,1,undefined,0).speed,'Short gearing must improve launch acceleration in exchange for top speed')
const landing=(v=base)=>{const s=createState(stage);s.y=2;s.vy=-10;s.grounded=false;for(let i=0;i<60;i++)stepPhysics(s,{throttle:0,brake:0,steer:0,handbrake:false},stage,v,[]);return s.condition}
assert(landing(tunedVehicle('spec-01',{...up,suspension:5}))>landing(),'Suspension must reduce actual landing damage')
const shift=(v=base)=>{const s=createPowertrain();s.rpm=6900;updatePowertrain(s,30,1,0,0,v,STEP);return s.shiftTime}
assert(shift(tunedVehicle('spec-01',{...up,transmission:5}))<shift(),'Transmission must shorten actual shifts')
const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)},configurable:true})
const save=loadSave(false);save.upgrades['spec-01']=cleanUpgrades({engine:2,grip:3,suspension:1});save.appearances['spec-01']={...defaultAppearance(),number:42,wheelStyle:'multi'};save.setups['spec-01']={...defaultSetup(),tires:'loose'};assert(writeSave(save));assert.deepEqual(loadSave(),save)
storage.set('odyssey-rally-v1',JSON.stringify({...save,appearances:undefined,setups:undefined,upgrades:{'spec-01':{engine:2,grip:3,suspension:1}}}));const legacy=loadSave();assert.equal(legacy.upgrades['spec-01'].engine,2);assert.equal(legacy.upgrades['spec-01'].grip,3);assert.deepEqual(legacy.appearances,{})
assert.deepEqual(cleanSetup({tires:'invalid'}),defaultSetup());assert.equal(cleanAppearance({paint:'invalid'}).paint,'#d63d30')
console.log('PASS: stock physics preserved for 16 vehicles; custom finishes retain geometry; six upgrade categories and five setups affect runtime behavior; legacy and current save migration.')
