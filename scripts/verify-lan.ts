import assert from 'node:assert/strict'
import {startLanServer} from '../lib/rally/lan/server'
import {LanClient} from '../lib/rally/lan/client'
import {lanAddress,type Pose} from '../lib/rally/lan/protocol'
import {cleanAppearance} from '../lib/rally/vehicle-options'
import {RallyRace} from '../lib/rally/rally-ai'
import {getStage,withEnvironment} from '../lib/rally/stages'
import {RallyWorld} from '../lib/rally/world'
import {disposeObject} from '../lib/rally/car-model'

const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(test:()=>boolean,label:string,timeout=10000){const end=Date.now()+timeout;while(!test()){if(Date.now()>end)throw new Error('Timed out: '+label);await delay(20)}}
async function main(){
 assert.throws(()=>lanAddress('example.com',37848));assert.throws(()=>lanAddress('8.8.8.8',37848));assert.equal(lanAddress('192.168.1.2',37848),'ws://192.168.1.2:37848/rally')
 const server=startLanServer({host:'127.0.0.1',port:0,pin:'test-room'}),port=await server.ready
 const hello={name:'Client A',mode:'host' as const,pin:'test-room',vehicleId:'swift-02',appearance:cleanAppearance(null)}
 const a=new LanClient('127.0.0.1',port,hello),b=new LanClient('127.0.0.1',port,{...hello,mode:'join',name:'Client B'}),wrong=new LanClient('127.0.0.1',port,{...hello,pin:'wrong'})
 let world:RallyWorld|null=null,timer:ReturnType<typeof setInterval>|undefined
 try{
  wrong.connect();await until(()=>!!wrong.error,'reject wrong room code');assert(!wrong.connected);wrong.close()
  a.connect();await until(()=>a.connected,'host connection');b.connect();await until(()=>b.connected&&a.room?.players.length===2,'second independent client connection')
  b.configure({...b.room!.config,stageId:'cloudline'});await delay(100);assert.equal(a.room!.config.stageId,'alpine-pass','Only host controls stage')
  a.start();await until(()=>a.error.includes('ready'),'reject unready start');assert.equal(a.room!.phase,'lobby')
  a.configure({...a.room!.config,ai:true});await until(()=>b.room?.config.ai===true,'shared AI option');a.setReady(true);b.setReady(true);await until(()=>a.room!.players.every(p=>p.ready),'readiness')
  a.start();await until(()=>a.room?.phase==='loading'&&b.room?.phase==='loading','loading barrier');a.loaded();await delay(100);assert.equal(a.room!.phase,'loading');b.loaded()
  await until(()=>a.room?.phase==='race'&&b.room?.phase==='race','synchronized countdown');assert.equal(a.room!.startAt,b.room!.startAt)
  const stage=withEnvironment(getStage(a.room!.config.stageId),a.room!.config);world=new RallyWorld(stage,false)
  // Two independent headless game clients use the actual driving physics/AI controller.
  // These are test drivers, not in-game stand-ins for a network opponent.
  const drivers=[a,b].map(client=>{const race=new RallyRace(stage,'normal',undefined,1),r=race.racers[0],p=client.me!.pose!;r.state.x=p[0];r.state.y=p[1];r.state.z=p[2];r.state.heading=p[3];client.onRecovery=(checkpoint,pose)=>{r.checkpoint=checkpoint;r.state.x=pose[0];r.state.y=pose[1];r.state.z=pose[2];r.state.heading=pose[3];r.state.vx=0;r.state.vz=0;r.state.speed=0;r.planAge=1};return {client,race,r,lastSend:0}})
  let previous=Date.now(),reconnected=false,recoverSent=false
  timer=setInterval(()=>{
   const now=Date.now(),dt=Math.min(.1,(now-previous)/1000);previous=now
   for(const d of drivers){
    if(d.client.now<d.client.room!.startAt||!d.client.healthy)continue
    d.race.advance(dt,(z,x)=>world!.query(z,x))
    if(now-d.lastSend>=50){d.lastSend=now;const s=d.r.state;d.client.pose([s.x,s.y,s.z,s.heading,-s.pitch,s.roll,s.speed,s.steering,s.brake])}
   }
   if(a.elapsed>3&&!recoverSent){recoverSent=true;a.recover()}
   if(a.elapsed>5&&!reconnected){reconnected=true;(b as any).socket.close()}
  },1000/60)
  await until(()=>a.elapsed>8&&b.connected,'real socket reconnection',18000)
  assert(a.samples.has(b.id)&&b.samples.has(a.id),'Each client receives the other actual network participant')
  console.log('PASS: two real WebSocket game clients, host authority, readiness/load barrier, same start clock, pose exchange, recovery and reconnect. Driving full stage…')
  await until(()=>a.room?.phase==='results'&&b.room?.phase==='results','both clients finish actual stage',150000)
  const humans=a.room!.players.filter(p=>!p.bot)
  assert(humans.every(p=>p.finish!==null&&!p.dnf&&p.checkpoint===stage.gates.length),'Both physics-driven clients must finish all ordered gates')
  assert(humans.every(p=>p.splits.every((v,i,s)=>i===0||v>s[i-1])))
  assert(a.room!.players.some(p=>p.bot&&(p.distance>0||p.finish!==null)),'Real server AI must move')
  assert.deepEqual(a.room!.players.map(p=>[p.id,p.finish]),b.room!.players.map(p=>[p.id,p.finish]))
  console.log('PASS: full rally checkpoint order, shared finish times/results and live authoritative AI.',humans.map(p=>[p.name,p.finish]))
  clearInterval(timer);a.rematch();await until(()=>a.room?.phase==='lobby'&&b.room?.phase==='lobby','rematch');assert(a.room!.players.every(p=>!p.ready&&p.checkpoint===0))
  b.close();await until(()=>a.room?.players.length===1,'leave lobby');console.log('PASS: rematch reset and leave cleanup. Physical two-device Wi-Fi/Android test still required.')
 }finally{if(timer)clearInterval(timer);a.close();b.close();wrong.close();server.close();if(world)disposeObject(world.group)}
}
main().catch(error=>{console.error(error);process.exitCode=1})
