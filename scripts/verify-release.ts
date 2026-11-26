import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {STAGES,route,locateRoute} from '../lib/rally/stages'
import {CAMPAIGN_STAGES} from '../lib/rally/campaign-data'
import {RallyWorld} from '../lib/rally/world'
import {RallyRace} from '../lib/rally/rally-ai'
import {RallyEngine} from '../lib/rally/engine'
import {disposeObject} from '../lib/rally/car-model'

// Deterministic five-car workload. Handling coefficients changed intentionally in the LAN pass;
// compare repeat runs here; handling/course tests cover the new behavior.
for(const stage of [STAGES[0],CAMPAIGN_STAGES[0]]){
 const world=new RallyWorld(stage,false)
 const points=Array.from({length:120},(_,i)=>route(stage,i*stage.length/120))
 const timings:number[]=[]
 let signature='',baseline=''
 for(let pass=0;pass<3;pass++){
  const race=new RallyRace(stage),start=performance.now()
  for(let tick=0;tick<1800;tick++){
   const p=points[tick%points.length]
   world.query(p.z,p.x)
   for(let wheel=0;wheel<6;wheel++)locateRoute(stage,p.x+wheel*.2,p.z)
   race.advance(1/60,(z,x)=>world.query(z,x))
  }
  timings.push(performance.now()-start)
  signature=createHash('sha256').update(JSON.stringify(race.snapshot())).digest('hex')
  if(pass===0)baseline=signature
  else assert.equal(signature,baseline,'Identical new-handling simulations must stay deterministic')
 }
 // Query results retain bin order, including empty regions and alternating car positions.
 for(const p of [...points,{x:90000,z:90000}]){
  const expected=[]
  if(stage.path){
   const bx=Math.floor(p.x/40),bz=Math.floor(p.z/40)
   for(let a=bx-1;a<=bx+1;a++)for(let b=bz-1;b<=bz+1;b++)expected.push(...world.obstacles.filter(o=>Math.floor(o.x/40)===a&&Math.floor(o.z/40)===b))
  }else{
   const bin=Math.floor(-p.z/40)
   for(let b=bin-1;b<=bin+1;b++)expected.push(...world.obstacles.filter(o=>Math.floor(-o.z/40)===b))
  }
  assert.deepEqual(world.query(p.z,p.x),expected)
 }
 console.log(stage.id,'median-ms',timings.sort((a,b)=>a-b)[1].toFixed(1),'state',signature)
 disposeObject(world.group)
}

// Exercise the actual engine input methods without allocating a WebGL renderer.
const engine=Object.create(RallyEngine.prototype) as any
Object.assign(engine,{cameraRig:{photo:false},keys:new Map(),input:{throttle:0,brake:0,steer:0,handbrake:false},gamepadButtons:[],audio:{unlock(){},update(){}},clock:{reset(){}},autosave(){},ignite(){},paused:false,finished:false,disposed:false,contextLost:false})
engine.setInput('KeyW',true,'touch-1');engine.setInput('KeyW',true,'touch-1');engine.setInput('KeyW',true,'keyboard')
assert.equal(engine.keys.get('KeyW').size,2)
engine.setInput('KeyW',false,'touch-1');assert.equal(engine.input.throttle,1)
engine.setInput('KeyW',false,'keyboard');assert.equal(engine.input.throttle,0)
engine.setInput('KeyS',true,'touch-2');assert.equal(engine.input.brake,1);assert.equal(engine.input.throttle,0)
engine.setInput('KeyA',true);assert.equal(engine.input.steer,-1)
engine.setInput('KeyD',true);assert.equal(engine.input.steer,0)
engine.setInput('KeyA',false);assert.equal(engine.input.steer,1)
engine.setInput('Space',true);engine.setPaused(true)
assert.deepEqual(engine.input,{throttle:0,brake:0,steer:0,handbrake:false})
engine.setInput('KeyW',true);assert.equal(engine.input.throttle,0)
engine.setPaused(false);engine.setInput('KeyW',true);assert.equal(engine.input.throttle,1)
engine.clearInput();assert.equal(engine.keys.size,0);assert.equal(engine.input.throttle,0)
engine.contextLost=true;engine.setInput('KeyW',true);assert.equal(engine.input.throttle,0)
console.log('PASS: independent keyboard/touch sources, repeated presses, immediate release, opposing steering, separated pedals, pause/resume and lost-context input rejection.')

