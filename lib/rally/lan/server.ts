import http from 'node:http'
import {networkInterfaces} from 'node:os'
import {randomBytes,randomInt} from 'node:crypto'
// ws is deliberately server-only. It is excluded from the browser bundle.
// @ts-ignore -- CJS server dependency; protocol data is validated below.
import {WebSocketServer} from 'ws'
import {getStage,route,safePose,crossesGate,locateRoute,withEnvironment} from '../stages'
import {getVehicle,VEHICLES} from '../vehicles'
import {cleanAppearance} from '../vehicle-options'
import {RallyRace} from '../rally-ai'
import {RallyWorld} from '../world'
import {disposeObject} from '../car-model'
import {LAN_PORT,LAN_VERSION,type LanConfig,type LanPlayer,type LanRoom,type Pose} from './protocol'

type Peer=LanPlayer&{socket:any;token:string;lastSeen:number;lastPose:number;seq:number;budget:number;window:number}
const point=(p:Pose)=>({x:p[0],y:p[1],z:p[2]})
const poseOf=(s:any):Pose=>[s.x,s.y,s.z,s.heading,-s.pitch,s.roll,s.speed,s.steering,s.brake]
const finitePose=(v:unknown):v is Pose=>Array.isArray(v)&&v.length===9&&v.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(v[0])<50000&&Math.abs(v[1])<5000&&Math.abs(v[2])<50000&&Math.abs(v[6])<130&&Math.abs(v[7])<=1&&v[8]>=0&&v[8]<=1
export function startLanServer({port=LAN_PORT,host='0.0.0.0',pin=String(randomInt(100000,1000000))}:{port?:number;host?:string;pin?:string}={}){
  const addresses=Object.values(networkInterfaces()).flatMap(list=>(list??[]).filter(n=>n.family==='IPv4'&&!n.internal).map(n=>n.address))
  let phase:LanRoom['phase']='lobby',raceId=0,hostId='',startAt=0,loadingAt=0,firstFinish=0
  let config:LanConfig={stageId:'alpine-pass',weather:'stage',timeOfDay:'stage',ai:false,difficulty:'normal'}
  let stage=withEnvironment(getStage(config.stageId),config),ai:RallyRace|null=null,world:RallyWorld|null=null,lastTick=Date.now()
  const peers=new Map<string,Peer>(),sockets=new Set<any>()
  let bots:LanPlayer[]=[]
  const publicPlayer=(p:Peer):LanPlayer=>({id:p.id,name:p.name,vehicleId:p.vehicleId,appearance:p.appearance,ready:p.ready,loaded:p.loaded,connected:p.connected,bot:false,dnf:p.dnf,checkpoint:p.checkpoint,distance:p.distance,splits:p.splits,finish:p.finish,pose:p.pose,stamp:p.stamp})
  const room=():LanRoom=>({phase,raceId,hostId,config,startAt,serverNow:Date.now(),addresses,port:(server.address() as any)?.port??port,players:[...Array.from(peers.values(),publicPlayer),...bots]})
  const send=(socket:any,data:unknown)=>{if(socket?.readyState===1&&socket.bufferedAmount<128*1024)socket.send(JSON.stringify(data))}
  const broadcast=()=>{const message={type:'room',room:room()};for(const p of peers.values())send(p.socket,message)}
  const error=(socket:any,message:string)=>send(socket,{type:'error',message})
  const reset=()=>{phase='lobby';startAt=0;firstFinish=0;bots=[];ai=null;if(world)disposeObject(world.group);world=null;for(const p of peers.values()){p.ready=false;p.loaded=false;p.dnf=false;p.finish=null;p.checkpoint=0;p.splits=[];p.pose=null;p.seq=-1;p.distance=0}broadcast()}
  const disconnect=(p:Peer)=>{p.connected=false;p.socket=null;p.lastSeen=Date.now();broadcast()}
  const remove=(p:Peer)=>{peers.delete(p.id);if(hostId===p.id)hostId=Array.from(peers.values()).find(v=>v.connected)?.id??'';if(!peers.size)reset();else broadcast()}
  const server=http.createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('ODYSSEY LAN race server. Connect from Multiplayer using the LAN address, port and room code.\n')})
  const wss=new WebSocketServer({server,path:'/rally',maxPayload:4096,perMessageDeflate:false})
  // HTTP server's ready promise reports bind failures; avoid a second unhandled ws error.
  wss.on('error',()=>{})
  wss.on('connection',(socket:any)=>{
    if(sockets.size>=12){socket.close(1013,'Server full');return}
    sockets.add(socket);let peer:Peer|undefined,closed=false
    const helloTimeout=setTimeout(()=>{if(!peer)socket.close(1008,'Join timeout')},5000)
    socket.on('error',()=>{})
    socket.on('message',(raw:Buffer)=>{
      let m:any;try{m=JSON.parse(raw.toString())}catch{socket.close(1008,'Invalid JSON');return}
      if(!m||typeof m!=='object')return
      const now=Date.now()
      if(!peer){
        if(m.type!=='hello'||m.version!==LAN_VERSION||m.pin!==pin){error(socket,'Wrong room code or incompatible game version.');socket.close(1008);return}
        if(m.token){
          peer=Array.from(peers.values()).find(p=>p.token===m.token&&!p.connected&&!p.dnf&&now-p.lastSeen<15000)
          if(!peer){error(socket,'Reconnect window expired. Leave and join the next race.');socket.close(1008);return}
          peer.socket=socket;peer.connected=true;peer.seq=-1;peer.lastPose=now;peer.lastSeen=now
        }else{
          if(phase!=='lobby'||peers.size>=4){error(socket,'Race already started or four-player room is full.');socket.close(1008);return}
          if((m.mode==='host'&&peers.size>0)||(m.mode!=='host'&&!hostId)){error(socket,'Host must create the lobby first.');socket.close(1008);return}
          if(!VEHICLES.some(v=>v.id===m.vehicleId)){error(socket,'Unknown vehicle.');socket.close(1008);return}
          const id=randomBytes(6).toString('hex')
          peer={id,name:String(m.name??'Driver').replace(/[\x00-\x1f]/g,'').trim().slice(0,20)||'Driver',vehicleId:m.vehicleId,appearance:cleanAppearance(m.appearance),ready:false,loaded:false,connected:true,bot:false,dnf:false,checkpoint:0,distance:0,splits:[],finish:null,pose:null,stamp:now,socket,token:randomBytes(24).toString('hex'),lastSeen:now,lastPose:now,seq:-1,budget:0,window:now}
          peers.set(id,peer);if(m.mode==='host')hostId=id
        }
        clearTimeout(helloTimeout);send(socket,{type:'welcome',id:peer.id,token:peer.token,room:room()});broadcast();return
      }
      peer.lastSeen=now
      if(now-peer.window>1000){peer.window=now;peer.budget=0}
      if(++peer.budget>90){socket.close(1008,'Message limit exceeded');return}
      if(m.type==='ping'){send(socket,{type:'pong',sent:m.sent,serverNow:now});return}
      if(m.type==='leave'){closed=true;remove(peer);socket.close();return}
      if(m.type==='ready'&&phase==='lobby'){peer.ready=m.ready===true;broadcast();return}
      if(m.type==='config'&&peer.id===hostId&&phase==='lobby'){
        if(getStage(m.config?.stageId).id!==m.config?.stageId)return
        config={stageId:m.config.stageId,weather:['stage','clear','cloudy','rain','heavy-rain','mist','dust'].includes(m.config.weather)?m.config.weather:'stage',timeOfDay:['stage','morning','noon','sunset','night'].includes(m.config.timeOfDay)?m.config.timeOfDay:'stage',ai:m.config.ai===true,difficulty:['easy','normal','hard'].includes(m.config.difficulty)?m.config.difficulty:'normal'}
        for(const p of peers.values())p.ready=false;broadcast();return
      }
      if(m.type==='start'&&peer.id===hostId&&phase==='lobby'){
        if(peers.size<2||Array.from(peers.values()).some(p=>!p.connected||!p.ready)){error(socket,'At least two connected, ready drivers are required.');return}
        stage=withEnvironment(getStage(config.stageId),config);raceId++;phase='loading';loadingAt=now
        const spawn=safePose(stage,0)
        Array.from(peers.values()).forEach((p,i)=>{const side=i%2?-1.6:1.6,row=Math.floor(i/2)*5;p.pose=[spawn.x+Math.cos(spawn.heading)*side+Math.sin(spawn.heading)*row,spawn.y,spawn.z-Math.sin(spawn.heading)*side+Math.cos(spawn.heading)*row,spawn.heading,0,0,0,0,0];p.stamp=now;p.loaded=false;p.seq=-1;p.checkpoint=0;p.splits=[];p.distance=0;p.finish=null;p.dnf=false;p.lastPose=now})
        try{if(config.ai){world=new RallyWorld(stage,false);ai=new RallyRace(stage,config.difficulty);bots=ai.racers.map((r,i)=>({id:'bot-'+i,name:['M. Vale','S. Arun','J. Reed','N. Sol'][i],vehicleId:r.vehicle.id,appearance:cleanAppearance(null),ready:true,loaded:true,connected:true,bot:true,dnf:false,checkpoint:0,distance:0,splits:[],finish:null,pose:poseOf(r.state),stamp:now}))}}catch{reset();error(socket,'Could not prepare AI stage. Try without AI.');return}
        broadcast();return
      }
      if(m.type==='loaded'&&m.raceId===raceId&&phase==='loading'){
        peer.loaded=true
        broadcast();return
      }
      if(m.type==='rematch'&&peer.id===hostId&&phase==='results'){reset();return}
      if(m.type==='recover'&&m.raceId===raceId&&phase==='race'&&now>=startAt&&!peer.dnf&&peer.finish===null){
        const s=safePose(stage,peer.checkpoint);peer.pose=[s.x,s.y,s.z,s.heading,0,0,0,0,0];peer.lastPose=now;peer.stamp=now
        send(socket,{type:'recover',raceId,checkpoint:peer.checkpoint,pose:peer.pose});return
      }
      if(m.type==='pose'&&m.raceId===raceId&&phase==='race'&&now>=startAt&&!peer.dnf&&peer.finish===null){
        if(!Number.isInteger(m.seq)||m.seq<=peer.seq||!finitePose(m.pose))return
        const pose=m.pose as Pose,before=peer.pose!,dt=Math.min(2,Math.max(.02,(now-peer.lastPose)/1000))
        if(Math.hypot(pose[0]-before[0],pose[2]-before[2])>130*dt+3)return
        peer.seq=m.seq;peer.pose=pose;peer.stamp=now;peer.lastPose=now
        if(crossesGate(stage,peer.checkpoint,point(before),point(pose))){
          peer.checkpoint++;peer.splits.push((now-startAt)/1000)
          if(peer.checkpoint===stage.gates.length){peer.finish=(now-startAt)/1000;if(!firstFinish)firstFinish=now;broadcast()}
        }
        peer.distance=Math.min(stage.length,Math.max(0,locateRoute(stage,pose[0],pose[2]).distance));return
      }
    })
    socket.on('close',()=>{clearTimeout(helloTimeout);sockets.delete(socket);if(peer&&!closed&&peer.socket===socket)disconnect(peer)})
  })
  const tick=setInterval(()=>{
    const now=Date.now()
    for(const p of peers.values()){
      if(p.connected&&now-p.lastSeen>(phase==='loading'?45000:10000)){p.socket?.terminate();continue}
      if(!p.connected&&now-p.lastSeen>15000){if(phase==='lobby'||phase==='loading'){remove(p)}else if(!p.dnf){p.dnf=true;if(p.id===hostId)hostId=Array.from(peers.values()).find(v=>v.connected)?.id??hostId;broadcast()}}
    }
    if(phase==='loading'){
      // Recheck membership as well as acknowledgements: leaving/reconnecting must not strand ready drivers.
      if(peers.size<2){reset();for(const p of peers.values())error(p.socket,'A driver left while loading. At least two drivers are required.');return}
      if(Array.from(peers.values()).every(p=>p.loaded&&p.connected)){
        phase='race';startAt=now+6000;lastTick=startAt;for(const p of peers.values())p.lastPose=startAt;broadcast()
      }else if(now-loadingAt>45000){reset();for(const p of peers.values())error(p.socket,'Loading timed out. All players must keep the game open.');return}
    }
    if(phase==='race'){
      if(now>=startAt&&ai&&world){
        ai.advance(Math.min(.1,(now-Math.max(lastTick,startAt))/1000),(z,x)=>world!.query(z,x))
        ai.racers.forEach((r,i)=>{const b=bots[i];b.pose=poseOf(r.state);b.stamp=now;b.checkpoint=r.checkpoint;b.distance=r.distance;b.splits=r.splits;if(r.finish!==null&&b.finish===null){b.finish=(now-startAt)/1000;if(!firstFinish)firstFinish=now}})
      }
      lastTick=now
      const humans=Array.from(peers.values())
      if(humans.every(p=>p.finish!==null||p.dnf)||(firstFinish&&now-firstFinish>120000)||now-startAt>1800000){for(const p of humans)if(p.finish===null)p.dnf=true;for(const p of bots)if(p.finish===null)p.dnf=true;phase='results';broadcast()}
      // Shared authoritative timer/gates/AI, client-authoritative human vehicle movement.
      broadcast()
    }
  },50)
  const ready=new Promise<number>((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve((server.address() as any).port))})
  const close=()=>{clearInterval(tick);for(const s of sockets)s.terminate();wss.close();server.close();if(world)disposeObject(world.group);world=null}
  return {ready,close,room,pin,addresses}
}
