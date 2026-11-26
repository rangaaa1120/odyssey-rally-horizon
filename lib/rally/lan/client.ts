import {LAN_VERSION,lanAddress,type LanRoom,type LanConfig,type Pose} from './protocol'
import type {Appearance} from '../vehicle-options'
export class LanClient {
  room:LanRoom|null=null
  id='';connected=false;error='';offset=0;lastReceived=0
  readonly samples=new Map<string,{poses:Pose[];times:number[];index:number;count:number}>()
  onRecovery:((checkpoint:number,pose:Pose)=>void)|null=null
  private socket:WebSocket|null=null
  private token='';private stopped=false;private seq=0;private notified=0;private bestPing=Infinity
  private listeners=new Set<()=>void>()
  private pingTimer:ReturnType<typeof setInterval>|null=null
  private retry:ReturnType<typeof setTimeout>|null=null
  private timeout:ReturnType<typeof setTimeout>|null=null
  private failedAt=0
  private lastRecover=0
  constructor(readonly address:string,readonly port:number,private hello:{mode:'host'|'join';pin:string;name:string;vehicleId:string;appearance:Appearance}){lanAddress(address,port)}
  subscribe(fn:()=>void){this.listeners.add(fn);return()=>{this.listeners.delete(fn)}}
  private notify(){this.notified=Date.now();for(const fn of this.listeners)fn()}
  get now(){return Date.now()+this.offset}
  get elapsed(){return Math.max(0,(this.now-(this.room?.startAt??this.now))/1000)}
  get healthy(){return this.connected&&Date.now()-this.lastReceived<2500}
  get me(){return this.room?.players.find(p=>p.id===this.id)}
  connect(){
    if(this.stopped)return
    const socket=new WebSocket(lanAddress(this.address,this.port));this.socket=socket
    this.timeout=setTimeout(()=>{if(!this.connected){this.error='Connection timed out. Check address, room code, Wi-Fi and host firewall.';socket.close();this.notify()}},8000)
    socket.onopen=()=>socket.send(JSON.stringify({type:'hello',version:LAN_VERSION,...this.hello,token:this.token||undefined}))
    socket.onmessage=event=>{
      let m:any;try{m=JSON.parse(event.data)}catch{return}
      this.lastReceived=Date.now()
      if(m.type==='error'){this.error=String(m.message);this.notify();return}
      if(m.type==='welcome'){
        const reconnect=!!this.token;this.id=m.id;this.token=m.token;this.connected=true;this.error='';this.failedAt=0;this.seq=0;this.bestPing=Infinity
        if(this.timeout)clearTimeout(this.timeout)
        this.offset=m.room.serverNow-Date.now();this.acceptRoom(m.room);this.notify()
        this.send({type:'ping',sent:Date.now()})
        if(this.pingTimer)clearInterval(this.pingTimer)
        this.pingTimer=setInterval(()=>this.send({type:'ping',sent:Date.now()}),1000)
        if(reconnect&&m.room.phase==='race')this.recover()
      }else if(m.type==='room'){this.acceptRoom(m.room)}
      else if(m.type==='pong'){
        const rtt=Date.now()-m.sent;if(rtt>=0&&rtt<this.bestPing){this.bestPing=rtt;this.offset=m.serverNow+rtt/2-Date.now()}
      }else if(m.type==='recover'&&m.raceId===this.room?.raceId){this.onRecovery?.(m.checkpoint,m.pose)}
    }
    socket.onerror=()=>{this.error='Cannot reach LAN server. Start the server, check Wi-Fi / room code and allow its port on your private network.';this.notify()}
    socket.onclose=()=>{
      if(this.socket!==socket)return
      this.connected=false;if(this.timeout)clearTimeout(this.timeout);if(this.pingTimer)clearInterval(this.pingTimer)
      if(!this.stopped&&this.token){if(!this.failedAt)this.failedAt=Date.now();if(Date.now()-this.failedAt<14000){this.error='Connection interrupted — reconnecting (race clock continues).';this.retry=setTimeout(()=>this.connect(),1000)}else this.error='Disconnected. Leave the room and join the next race.'}
      else if(!this.stopped&&!this.error)this.error='Server closed the connection.'
      this.notify()
    }
  }
  private acceptRoom(room:LanRoom){
    const changed=this.room?.phase!==room.phase||this.room?.raceId!==room.raceId
    if(this.room?.raceId!==room.raceId)this.samples.clear()
    this.room=room
    for(const p of room.players){if(!p.pose)continue;const old=this.samples.get(p.id);if(!old){this.samples.set(p.id,{poses:Array(6).fill(p.pose),times:Array(6).fill(p.stamp),index:0,count:1})}else if(p.stamp>old.times[old.index]){old.index=(old.index+1)%6;old.poses[old.index]=p.pose;old.times[old.index]=p.stamp;old.count=Math.min(6,old.count+1)}}
    if(changed||Date.now()-this.notified>=200)this.notify()
  }
  private send(value:unknown){if(this.socket?.readyState===WebSocket.OPEN&&this.socket.bufferedAmount<32768)this.socket.send(JSON.stringify(value))}
  setReady(ready:boolean){this.send({type:'ready',ready})}
  configure(config:LanConfig){this.send({type:'config',config})}
  start(){this.send({type:'start'})}
  loaded(){this.send({type:'loaded',raceId:this.room?.raceId})}
  rematch(){this.send({type:'rematch'})}
  recover(){const now=Date.now();if(now-this.lastRecover<500)return;this.lastRecover=now;this.send({type:'recover',raceId:this.room?.raceId})}
  pose(pose:Pose){this.send({type:'pose',raceId:this.room?.raceId,seq:this.seq++,pose})}
  close(){this.stopped=true;this.send({type:'leave'});if(this.retry)clearTimeout(this.retry);if(this.timeout)clearTimeout(this.timeout);if(this.pingTimer)clearInterval(this.pingTimer);this.socket?.close();this.connected=false;this.listeners.clear();this.onRecovery=null}
}
