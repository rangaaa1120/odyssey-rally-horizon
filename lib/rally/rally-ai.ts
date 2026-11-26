import { clamp, createState, stepPhysics, needsRecovery, type CarState, type Input, type Obstacle } from './physics'
import { route, locateRoute, crossesGate, surfaceAt, type Stage } from './stages'
import { getVehicle, type Vehicle } from './vehicles'

export type AIDifficulty='easy'|'normal'|'hard'
export type RacerSave={id:string;state:CarState;checkpoint:number;splits:number[];finish:number|null;hold:number;recoveries:number}
export type RaceSave={version:1;difficulty:AIDifficulty;time:number;racers:RacerSave[]}
export type Standing={id:string;name:string;vehicle:string;personality:string;distance:number;checkpoint:number;time:number;finish:number|null;position:number}
export type RaceTiming={standings:Standing[];position:number;ahead:number|null;behind:number|null;split:number|null;delta:number|null;reference:string;sectorTime:number|null;settled:boolean}
const profiles=[
  {id:'swift-02',name:'M. Vale',personality:'Cautious',pace:.90,line:.14,exit:.82},
  {id:'auron-qr',name:'S. Arun',personality:'Balanced',pace:1,line:.22,exit:.94},
  {id:'kairo-gt',name:'J. Reed',personality:'Aggressive',pace:1.06,line:.32,exit:1},
  {id:'atlas-x4',name:'N. Sol',personality:'Fast / imperfect',pace:1.09,line:.45,exit:1},
] as const
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
type Driver=RacerSave & {vehicle:Vehicle;input:Input;targets:Float32Array;distance:number;planAge:number;previous:{x:number;y:number;z:number;heading:number}}

// Four non-contact rally competitors; the same physics, surfaces and ordered gates as the player.
// Route targets are baked once. Planning runs at 10 Hz, simulation at 60 Hz.
export class RallyRace {
  readonly racers:Driver[]=[]
  time=0
  private accumulator=0
  constructor(readonly stage:Stage,readonly difficulty:AIDifficulty='normal',saved?:RaceSave,count=4){
    for(const [index,p] of profiles.slice(0,count).entries()){
      const vehicle=getVehicle(p.id),state=createState(stage)
      const row=(Math.floor(index/2)+1)*4,lane=index%2===0?-1.3:1.3
      state.x+=Math.sin(state.heading)*row+Math.cos(state.heading)*lane;state.z+=Math.cos(state.heading)*row-Math.sin(state.heading)*lane
      const targets=new Float32Array(Math.ceil(stage.length/4)+1),level=difficulty==='easy'?.80:difficulty==='hard'?1.10:1
      for(let i=0;i<targets.length;i++){
        const d=i*4,a=route(stage,Math.max(0,d-6)),b=route(stage,d),c=route(stage,Math.min(stage.length,d+6))
        const h1=Math.atan2(b.x-a.x,b.z-a.z),h2=Math.atan2(c.x-b.x,c.z-b.z),curve=Math.abs(angle(h2-h1))/6
        const surface=surfaceAt(stage,b.x,b.z),grip=(surface==='mud'?.46:surface==='tarmac'?1:surface==='dirt'?.75:.82)*(stage.rain?.75:1)
        const slope=(c.y-a.y)/12,crest=Math.abs(c.y-2*b.y+a.y)/36
        targets[i]=clamp(Math.min(vehicle.topSpeed*.65,Math.sqrt((2.7+vehicle.grip*.18)*grip/Math.max(.003,curve)),.68/Math.max(.01,curve),crest>.035?10:99,b.width<7?16:26)*(1-Math.min(.23,Math.abs(slope)*.3))*level*p.pace,4,29)
      }
      // Backward braking envelope anticipates bends and crests rather than braking at their apex.
      for(let i=targets.length-2;i>=0;i--)targets[i]=Math.min(targets[i],Math.sqrt(targets[i+1]**2+2*vehicle.brake*.19*4))
      this.racers.push({id:p.id,state,vehicle,input:{throttle:0,brake:0,steer:0,handbrake:false},checkpoint:0,splits:[],finish:null,hold:index*.65,recoveries:0,targets,distance:locateRoute(stage,state.x,state.z).distance,planAge:1,previous:{...state}})
    }
    if(saved?.version===1&&saved.difficulty===difficulty&&Number.isFinite(saved.time)&&saved.time>=0&&saved.racers?.length===4){
      // Restore only complete, finite snapshots; old saves simply stage a fresh AI field.
      const valid=this.racers.every((r,i)=>{const a=saved.racers[i];return a?.id===r.id&&a.state&&Object.keys(r.state).every(k=>typeof r.state[k as keyof CarState]!=='number'||Number.isFinite(a.state[k as keyof CarState]))&&Array.isArray(a.state.contacts)&&a.state.contacts.length===4&&a.state.contacts.every(Number.isFinite)&&Number.isInteger(a.checkpoint)&&a.checkpoint>=0&&a.checkpoint<=stage.gates.length&&Array.isArray(a.splits)&&a.splits.length===a.checkpoint&&a.splits.every(Number.isFinite)&&Number.isFinite(a.hold)&&Number.isFinite(a.recoveries)&&(a.finish===null||Number.isFinite(a.finish))})
      if(valid){this.time=saved.time;this.racers.forEach((r,i)=>{const a=saved.racers[i];Object.assign(r,{state:{...a.state,contacts:[...a.state.contacts]},checkpoint:a.checkpoint,splits:[...a.splits],finish:a.finish,hold:a.hold,recoveries:a.recoveries});r.previous={...r.state};r.distance=locateRoute(stage,r.state.x,r.state.z).distance})}
    }
  }
  snapshot():RaceSave{return {version:1,difficulty:this.difficulty,time:this.time,racers:this.racers.map(r=>({id:r.id,state:{...r.state,contacts:[...r.state.contacts]},checkpoint:r.checkpoint,splits:[...r.splits],finish:r.finish,hold:r.hold,recoveries:r.recoveries}))}}
  advance(dt:number,query:(z:number,x:number)=>readonly Obstacle[]){
    this.accumulator+=Math.min(dt,.1)
    while(this.accumulator>=1/60){this.accumulator-=1/60;this.step(query)}
  }
  private step(query:(z:number,x:number)=>readonly Obstacle[]){
    this.time+=1/60
    for(const [index,r] of this.racers.entries()){
      if(r.finish!==null||this.time<r.hold)continue
      const s=r.state,p=profiles[index],near=locateRoute(this.stage,s.x,s.z),speed=Math.abs(s.speed)
      r.distance=near.distance;r.planAge+=1/60
      if(r.planAge>=.1){
        r.planAge=0
        const targetIndex=Math.min(r.targets.length-1,Math.max(0,Math.floor((near.distance+speed*.4)/4)))
        const targetSpeed=r.targets[targetIndex],look=clamp(4+speed*.38,5,13),target=route(this.stage,Math.min(this.stage.length+8,near.distance+look))
        // A small, deterministic line error, constrained inside the road. No random crash impulses.
        const offset=Math.sin(near.distance*.021+index*2)*p.line*Math.min(1,near.width/8)
        const dx=target.x+target.nx*offset-s.x,dz=target.z+target.nz*offset-s.z
        const error=angle(Math.atan2(-dx,-dz)-s.heading)
        r.input.steer=clamp(-error*3.2,-1,1)
        const correction=near.separation>near.width*.3?.65:1
        const imperfect=index===3?1-.1*Math.max(0,Math.sin(near.distance*.013)) :1
        const wanted=targetSpeed*correction*imperfect*Math.max(.38,1-Math.abs(error)*.45)
        r.input.brake=clamp((speed-wanted)*.35,0,.9)
        r.input.throttle=r.input.brake>.03?0:clamp((wanted-speed)*.45+.15,0,p.exit)
      }
      r.previous.x=s.x;r.previous.y=s.y;r.previous.z=s.z;r.previous.heading=s.heading
      stepPhysics(s,r.input,this.stage,r.vehicle,query(s.z,s.x),1/60)
      if(crossesGate(this.stage,r.checkpoint,r.previous,s)){
        r.checkpoint++;r.splits.push(this.time)
        if(r.checkpoint===this.stage.gates.length){r.finish=this.time;r.distance=this.stage.length;s.vx=0;s.vz=0;s.speed=0;continue}
      }
      if(needsRecovery(s,this.stage)||near.separation>near.width+5||near.distance>(this.stage.gates[r.checkpoint]??Infinity)+18){
        // Same last-gate recovery as the player. Clock keeps running, gates are never awarded.
        r.state=createState(this.stage,r.checkpoint,s.condition);r.previous={...r.state};r.hold=this.time+2;r.planAge=1;r.recoveries++
      }
    }
  }
  timing(player:{distance:number;checkpoint:number;time:number;finish:boolean},splits:number[],bestSplits?:number[]):RaceTiming{
    const standings:Standing[]=this.racers.map((r,i)=>({id:r.id,name:profiles[i].name,vehicle:r.vehicle.name,personality:profiles[i].personality,distance:r.finish!==null?this.stage.length:r.distance,checkpoint:r.checkpoint,time:r.finish??this.time,finish:r.finish,position:0}))
    standings.unshift({id:'player',name:'YOU',vehicle:'',personality:'',distance:player.distance,checkpoint:player.checkpoint,time:player.time,finish:player.finish?player.time:null,position:0})
    standings.sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.checkpoint-a.checkpoint||b.distance-a.distance)
    standings.forEach((s,i)=>s.position=i+1)
    const at=standings.findIndex(s=>s.id==='player'),gate=player.checkpoint-1,split=splits[gate]??null
    const best=bestSplits?.[gate],ai=this.racers.map(r=>r.splits[gate]).filter(Number.isFinite)
    const reference=typeof best==='number'&&Number.isFinite(best)?best:ai.length?Math.min(...ai):null
    return {standings,position:at+1,ahead:at>0?Math.max(0,standings[at-1].distance-player.distance):null,behind:at<standings.length-1?Math.max(0,player.distance-standings[at+1].distance):null,split,delta:split!==null&&reference!==null&&reference!==undefined?split-reference:null,reference:Number.isFinite(best)?'PERSONAL BEST':'AI AT SAME GATE',sectorTime:player.checkpoint>0&&split===null?null:player.time-(split??0),settled:standings.every(s=>s.finish!==null)}
  }
}
