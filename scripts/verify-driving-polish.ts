import assert from 'node:assert/strict'
import {createState,stepPhysics,FixedClock,STEP} from '../lib/rally/physics'
import {STAGES,withEnvironment,crossesGate,route} from '../lib/rally/stages'
import {VEHICLES} from '../lib/rally/vehicles'
import {VehicleMotion} from '../lib/rally/car-model'
import {loadSave,writeSave} from '../lib/rally/save'

const flat={...STAGES[0],knots:[[0,0,0,500],[10000,0,0,500]] as const,jumps:[],camber:[],tarmac:[],mud:[],length:10000}
const neutral={throttle:0,brake:0,steer:0,handbrake:false}
for(const v of VEHICLES){
  // A penetration correction is not an upward launch impulse.
  const s=createState(flat);s.y=-.12;s.vz=-12;s.speed=12
  for(let i=0;i<240;i++){stepPhysics(s,neutral,flat,v,[]);assert(s.grounded,v.id+' ordinary ground contact');assert.equal(s.y,0);assert.equal(s.vy,0)}
  const landing=createState(flat);landing.y=2;landing.vy=-6;landing.grounded=false
  let landed=false
  for(let i=0;i<360;i++){stepPhysics(landing,neutral,flat,v,[]);if(landed)assert(landing.grounded,v.id+' landing must not rebound forever');landed ||= landing.grounded}
  assert(landed)
  for(const speed of [5,15,35])for(const steer of [-1,1]){
    const c=createState(flat);c.vz=-speed;c.speed=speed
    stepPhysics(c,{...neutral,steer},flat,v,[]);assert.equal(c.steering,steer);assert(c.yawRate*steer<0)
    for(let i=0;i<120;i++)stepPhysics(c,{...neutral,steer},flat,v,[])
    assert(c.x*steer>0,v.id+' velocity follows steering, not just body heading')
    assert(Math.abs(c.yawRate)<1.8)
    stepPhysics(c,neutral,flat,v,[]);assert.equal(c.steering,0,'No residual control input')
    for(let i=0;i<600;i++)stepPhysics(c,neutral,flat,v,[])
    assert(c.slip<.1&&Math.abs(c.yawRate)<.01,v.id+' clean turn recovers')
  }
  const drift=createState(flat);drift.speed=20;drift.vz=-20
  for(let i=0;i<90;i++)stepPhysics(drift,{throttle:.4,brake:0,steer:.7,handbrake:true},flat,v,[])
  const peak=drift.slip;assert(peak>.1)
  for(let i=0;i<720;i++)stepPhysics(drift,neutral,flat,v,[])
  assert(drift.slip<peak*.1&&Math.abs(drift.yawRate)<.02,v.id+' drift settles')
  for(const fps of [30,60,120]){
    const m=new VehicleMotion(),p=createState(flat);m.update(p,0,v.suspension,true)
    p.grounded=false;p.vy=-8;m.update(p,1/fps,v.suspension);p.grounded=true;p.vy=0;p.impact=.5;m.update(p,1/fps,v.suspension)
    p.impact=0;for(let i=0;i<fps*3;i++)m.update(p,1/fps,v.suspension)
    assert(m.offset.length()<.001,v.id+' critically damped chassis settles')
  }
}
// Surface grip and braking are measured using the same car and entry velocity.
function stop(surface:'tarmac'|'gravel'|'dirt'|'mud',rain=false,desert=false){
  const stage=withEnvironment({...flat,surface,biome:desert?'desert':flat.biome},{weather:rain?'rain':'clear',timeOfDay:'noon'}),s=createState(stage)
  for(let i=0;i<240;i++)stepPhysics(s,neutral,stage,VEHICLES[0],[])
  s.vz=-20;s.speed=20
  for(let i=0;i<1800&&s.speed>.3;i++)stepPhysics(s,{...neutral,brake:1},stage,VEHICLES[0],[])
  return -s.z
}
const dry=stop('tarmac'),wet=stop('tarmac',true),gravel=stop('gravel'),dirt=stop('dirt'),mud=stop('mud'),sand=stop('gravel',false,true)
assert(dry<wet&&dry<gravel&&gravel<dirt&&dirt<sand&&sand<mud,'Surface-specific stopping distance')
console.log('Stopping metres', {dry,wet,gravel,dirt,sand,mud})
// All existing quick stages retain their checkpoints and remain steerable.
for(const stage of STAGES){
  const s=createState(stage);let checkpoint=0
  for(let i=0;i<120*220&&checkpoint<stage.gates.length;i++){
    const before={x:s.x,y:s.y,z:s.z},ahead=route(stage,-s.z+12),desired=-Math.atan2(ahead.x-s.x,12),angle=Math.atan2(Math.sin(desired-s.heading),Math.cos(desired-s.heading))
    stepPhysics(s,{throttle:s.speed<14?1:0,brake:s.speed>16?1:0,steer:Math.max(-1,Math.min(1,-angle*3)),handbrake:false},stage,VEHICLES[0],[])
    if(crossesGate(stage,checkpoint,before,s))checkpoint++
  }
  assert.equal(checkpoint,stage.gates.length,stage.id+' complete route');console.log(stage.id,'all gates')
}
const outcomes=[]
const jumpStage={...flat,jumps:[60]},jump=createState(jumpStage);jump.speed=32;jump.vz=-32
let airborne=false,landings=0,previousContact=true
for(let i=0;i<120*8;i++){stepPhysics(jump,{...neutral,throttle:1},jumpStage,VEHICLES[0],[]);airborne ||= !jump.grounded;if(!previousContact&&jump.grounded)landings++;previousContact=jump.grounded}
assert(airborne&&landings===1&&jump.grounded,'A real ramp launches once and settles after one landing')
const scrape=createState(flat);scrape.x=1.4;scrape.vx=-1;scrape.vz=-20;scrape.speed=20
stepPhysics(scrape,neutral,flat,VEHICLES[0],[{x:0,z:0,y:0,height:3,radius:.6}])
assert(Math.abs(scrape.vz)>18,'A light side scrape must not halve forward momentum')
for(const fps of [30,60,120]){const s=createState(flat),clock=new FixedClock();for(let i=0;i<fps*4;i++)clock.advance(1/fps,()=>stepPhysics(s,{...neutral,throttle:1,steer:.25},flat,VEHICLES[0],[]));outcomes.push(s)}
assert.deepEqual(outcomes[0],outcomes[1]);assert.deepEqual(outcomes[1],outcomes[2])
const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)},configurable:true})
const save=loadSave();assert.equal(save.settings.detailedHUD,false);save.settings.detailedHUD=true;writeSave(save);assert.equal(loadSave().settings.detailedHUD,true)
console.log('PASS: 16 vehicles; immediate steering/release; penetration and landing stability; clean turns; drift recovery; 30/60/120 Hz consistency; all quick-stage gates; optional HUD persistence.')
