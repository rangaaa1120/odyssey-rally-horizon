import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createState,stepPhysics,STEP} from '../lib/rally/physics'
import {STAGES,withEnvironment} from '../lib/rally/stages'
import {VEHICLES} from '../lib/rally/vehicles'
import {playerSteeringDemand} from '../lib/rally/handling'

const flat={...STAGES[0],knots:[[0,0,0,500],[10000,0,0,500]] as const,jumps:[],camber:[],tarmac:[],mud:[],length:10000}
const metrics=[]
for(const v of VEHICLES)for(const weather of ['clear','rain'] as const)for(const speed of [10,16,25]){
 const stage=withEnvironment(flat,{weather,timeOfDay:'noon'}),s=createState(stage)
 for(let i=0;i<240;i++)stepPhysics(s,{throttle:0,brake:0,steer:0,handbrake:false},stage,v,[])
 s.speed=speed;s.vz=-speed
 let maxSlip=0
 for(let tick=0;tick<120;tick++){
  const steer=playerSteeringDemand(1,s.speed,s.grip,v.wheelbase,v.steerResponse)
  stepPhysics(s,{throttle:.35,brake:0,steer,handbrake:false},stage,v,[])
  maxSlip=Math.max(maxSlip,s.slip)
  assert(Number.isFinite(s.x+s.z+s.yawRate+s.speed));assert(s.x>0,'A right input turns the actual trajectory right')
 }
 const pathTurn=Math.atan2(s.vx,-s.vz),bodyTurn=-s.heading
 const turnSlip=s.slip
 for(let tick=0;tick<120;tick++)stepPhysics(s,{throttle:0,brake:0,steer:0,handbrake:false},stage,v,[])
 assert.equal(s.steering,0,'Release remains neutral')
 metrics.push({id:v.id,weather,speed,pathTurn,bodyTurn,maxSlip,turnSlip,recoverySlip:s.slip})
}
const baselineIndex=process.argv.indexOf('--baseline')
if(baselineIndex>=0){fs.writeFileSync(process.argv[baselineIndex+1],JSON.stringify(metrics,null,2));console.log('Baseline saved:',metrics.filter(m=>m.id==='spec-01'));process.exit(0)}
const compareIndex=process.argv.indexOf('--compare')
if(compareIndex>=0){
 const before=JSON.parse(fs.readFileSync(process.argv[compareIndex+1],'utf8')) as typeof metrics
 for(let i=0;i<metrics.length;i++){
  const a=metrics[i],b=before[i]
  if(a.speed<=16)assert(a.pathTurn>b.pathTurn*1.08,`${a.id} ${a.weather}: tighter real cornering at ${a.speed*3.6} km/h`)
  assert(a.recoverySlip<.2,`${a.id}: loose-surface slide settles after release`)
  assert(Math.abs(a.bodyTurn-a.pathTurn)<.45,'Body rotation stays connected to direction of travel')
 }
 console.log('PASS: stronger actual cornering across 16 vehicles, dry/wet grip, slide recovery and immediate release.',metrics.filter(m=>m.id==='spec-01'))
}
