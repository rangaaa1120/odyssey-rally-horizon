import assert from 'node:assert/strict'
import {steeringAuthority,steeringDemand,steeringAngle,playerSteeringDemand} from '../lib/rally/handling'
import {createState,stepPhysics,STEP,FixedClock} from '../lib/rally/physics'
import {STAGES,withEnvironment,route,crossesGate} from '../lib/rally/stages'
import {VEHICLES} from '../lib/rally/vehicles'
import {loadSave,writeSave} from '../lib/rally/save'
const flat={...STAGES[0],knots:[[0,0,0,250],[10000,0,0,250]] as const,jumps:[],camber:[],tarmac:[],length:10000}
assert(steeringAuthority(8,2.5)>1.15,'Low-speed authority should improve tight corners')
assert(steeringAuthority(45,2.5)<.48,'High-speed authority should remain bounded')
assert(steeringDemand(.3)<.3,'Analog center response must be progressive')
assert.equal(steeringDemand(0,1.35),0);assert.equal(steeringDemand(-1,1),-1)
for(const vehicle of VEHICLES)for(const weather of ['clear','rain'] as const){
 const stage=withEnvironment(flat,{weather,timeOfDay:'noon'}),s=createState(stage)
 s.vz=-18;s.speed=18
 for(let i=0;i<1200;i++){
  const t=i*STEP,input={throttle:t<3?.6:0,brake:t>=3&&t<4?1:0,steer:t<1?.7:t<2?-.7:t<3?.6:0,handbrake:t>2&&t<2.3}
  stepPhysics(s,input,stage,vehicle,[])
  assert(Number.isFinite(s.x+s.y+s.z+s.heading+s.speed+s.yawRate));assert(Math.abs(s.yawRate)<1.8,'Yaw must stay bounded through reversal/braking/drift')
 }
 assert(Math.abs(s.steering)<.001,'Released wheel must center')
}
const s=createState(flat);s.steering=1
for(let i=0;i<12;i++)stepPhysics(s,{throttle:0,brake:0,steer:0,handbrake:false},flat,VEHICLES[0],[])
assert(s.steering<.025,'Centering should settle within 100ms, without input smoothing')
const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)},configurable:true})
const save=loadSave();save.settings.steeringSensitivity=.85;writeSave(save);assert.equal(loadSave().settings.steeringSensitivity,.85)
console.log('PASS: low/high speed steering authority, progressive input, fast centering, all 16 cars in dry/wet brake/drift/reversal maneuvers, sensitivity persistence.')

// Exercise the exact player mapping used inside the fixed-step engine loop.
for(const v of VEHICLES)for(const grip of [.38,.57,.82,1.1])for(const speed of [-9,0,3,8,15,25,45]){
 const steer=(axis:number,sensitivity=1,handbrake=false)=>playerSteeringDemand(axis,speed,grip,v.wheelbase,v.steerResponse,sensitivity,handbrake)
 assert.equal(steer(0),0,'Release is immediately neutral')
 assert.equal(steer(-1),-steer(1),'Left and right are symmetric, with no direction-change delay')
 assert(steer(.3)>0&&steer(.3)<steer(1),'Analog control remains progressive')
 assert(steer(1,.65)<steer(1),'Existing sensitivity still works')
 assert.equal(steer(1,1,true),1,'Handbrake keeps intentional full-lock drifting')
 if(Math.abs(speed)<=3)assert.equal(steer(1),1,'Keep parking and hairpin lock')
 const lateral=speed*speed*Math.tan(steeringAngle(speed,steer(1),v.steerResponse,v.wheelbase))/v.wheelbase
 assert(lateral<=12.31,'Full steering remains bounded by the tire model')
 if(Math.abs(speed)>=40)assert(lateral<=8.31,'Fast driving retains steering assistance')
}
const metrics=[]
for(const v of VEHICLES)for(const weather of ['clear','rain'] as const){
 const stage=withEnvironment({...flat,mud:[],surface:'gravel'},{weather,timeOfDay:'noon'})
 const run=(assist:boolean)=>{
  const c=createState(stage)
  for(let i=0;i<240;i++)stepPhysics(c,{throttle:0,brake:0,steer:0,handbrake:false},stage,v,[])
  c.speed=27;c.vz=-27
  let peakSlip=0,peakYaw=0
  for(let i=0;i<120;i++){
   const axis=i<30?1:i<60?-1:0
   const steer=assist?playerSteeringDemand(axis,c.speed,c.grip,v.wheelbase,v.steerResponse):axis
   stepPhysics(c,{throttle:.4,brake:0,steer,handbrake:false},stage,v,[])
   peakSlip=Math.max(peakSlip,c.slip);peakYaw=Math.max(peakYaw,Math.abs(c.yawRate))
   assert(Number.isFinite(c.x+c.z+c.speed+c.heading));if(axis===0)assert.equal(c.steering,0)
  }
  return {peakSlip,peakYaw}
 }
 const before=run(false),after=run(true)
 assert(after.peakSlip<before.peakSlip*.95,v.id+' reduces lateral slide during button corrections')
 assert(after.peakYaw<before.peakYaw*.95,v.id+' reduces abrupt yaw during button corrections')
 if(v===VEHICLES[0])metrics.push({weather,before,after})
}
console.log('PASS: player steering immediate/symmetric, grip-aware limits, low-speed lock, analog/sensitivity, handbrake bypass; less slide/yaw across all 16 cars in dry/wet corrections.',metrics)

for(const stage of STAGES){
 const c=createState(stage),v=VEHICLES[0];let gate=0
 for(let tick=0;tick<120*220&&gate<stage.gates.length;tick++){
  const before={x:c.x,y:c.y,z:c.z},ahead=route(stage,-c.z+12),desired=-Math.atan2(ahead.x-c.x,12)
  const error=Math.atan2(Math.sin(desired-c.heading),Math.cos(desired-c.heading))
  const steer=playerSteeringDemand(Math.max(-1,Math.min(1,-error*3)),c.speed,c.grip,v.wheelbase)
  stepPhysics(c,{throttle:c.speed<14?1:0,brake:c.speed>16?1:0,steer,handbrake:false},stage,v,[])
  if(crossesGate(stage,gate,before,c))gate++
 }
 assert.equal(gate,stage.gates.length,stage.id+' is completable with assisted player steering')
}
const outcomes=[30,60,120].map(fps=>{
 const c=createState(flat),clock=new FixedClock(),v=VEHICLES[0];let tick=0
 for(let frame=0;frame<fps*4;frame++)clock.advance(1/fps,()=>{
  const axis=tick<120?1:tick<240?-1:0;tick++
  stepPhysics(c,{throttle:.7,brake:0,steer:playerSteeringDemand(axis,c.speed,c.grip,v.wheelbase),handbrake:false},flat,v,[])
 })
 return c
})
assert.deepEqual(outcomes[0],outcomes[1]);assert.deepEqual(outcomes[1],outcomes[2])
console.log('PASS: assisted player clears all ten quick stages; identical handling at 30/60/120 render Hz.')
