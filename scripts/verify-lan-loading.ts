import assert from 'node:assert/strict'
// @ts-ignore -- The server already uses this CJS dependency without separate typings.
import WebSocket from 'ws'
import {startLanServer} from '../lib/rally/lan/server'
import {LAN_VERSION,type LanRoom} from '../lib/rally/lan/protocol'
import {cleanAppearance} from '../lib/rally/vehicle-options'

const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
async function until(test:()=>boolean,label:string,timeout=10000){
  const deadline=performance.now()+timeout
  while(!test()){
    if(performance.now()>deadline)throw new Error('Timed out: '+label)
    await delay(10)
  }
}

// Real sockets, not mocked server internals. Keep heartbeats active while the
// deliberately disconnected peer runs through the real reconnect deadline.
class Driver {
  socket:any
  room:LanRoom|null=null
  id=''
  token=''
  errors:string[]=[]
  heartbeat:ReturnType<typeof setInterval>|null=null
  constructor(port:number,mode:'host'|'join',token?:string){
    this.socket=new WebSocket(`ws://127.0.0.1:${port}/rally`)
    this.socket.on('error',(error:Error)=>this.errors.push(error.message))
    this.socket.on('open',()=>this.send({type:'hello',version:LAN_VERSION,mode,token,pin:'loading-test',name:'Test driver',vehicleId:'swift-02',appearance:cleanAppearance(null)}))
    this.socket.on('message',(raw:Buffer)=>{
      const message=JSON.parse(raw.toString())
      if(message.type==='welcome'){
        this.id=message.id;this.token=message.token;this.room=message.room
        this.heartbeat=setInterval(()=>this.send({type:'ping',sent:Date.now()}),1000)
      }else if(message.type==='room')this.room=message.room
      else if(message.type==='error')this.errors.push(String(message.message))
    })
    this.socket.on('close',()=>{if(this.heartbeat)clearInterval(this.heartbeat)})
  }
  send(message:unknown){if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(message))}
  loaded(raceId=this.room!.raceId){this.send({type:'loaded',raceId})}
  disconnect(){if(this.heartbeat)clearInterval(this.heartbeat);this.socket.terminate()}
}

async function withLoadingRoom(count:number,run:(drivers:Driver[],server:ReturnType<typeof startLanServer>,port:number)=>Promise<void>){
  const server=startLanServer({host:'127.0.0.1',port:0,pin:'loading-test'})
  const drivers:Driver[]=[]
  try{
    const port=await server.ready
    for(let i=0;i<count;i++){
      const driver=new Driver(port,i===0?'host':'join');drivers.push(driver)
      try{await until(()=>!!driver.id,'driver joins')}catch(error){throw new Error(`${(error as Error).message}: ${driver.errors.join('; ')||'no server response'}`)}
    }
    for(const driver of drivers)driver.send({type:'ready',ready:true})
    await until(()=>server.room().players.every(p=>p.ready),'all drivers ready')
    drivers[0].send({type:'start'})
    await until(()=>drivers.every(d=>d.room?.phase==='loading'),'loading starts')
    await run(drivers,server,port)
  }finally{
    for(const driver of drivers)driver.disconnect()
    server.close()
  }
}

async function main(){
  await Promise.all([
    withLoadingRoom(3,async([a,b,c],server)=>{
      a.loaded(a.room!.raceId-1);b.loaded(b.room!.raceId-1);c.loaded(c.room!.raceId-1)
      await delay(150)
      assert.equal(server.room().phase,'loading','Stale race IDs must not release the loading barrier')
      assert(server.room().players.every(p=>!p.loaded),'Stale acknowledgements must not mark anyone loaded')
      a.loaded();b.loaded()
      await until(()=>server.room().players.filter(p=>p.loaded).length===2,'two drivers loaded')
      c.send({type:'leave'})
      await until(()=>a.room?.phase==='race'&&b.room?.phase==='race','remaining loaded drivers start after third leaves')
      assert.equal(server.room().players.length,2)
      assert.equal(a.room!.startAt,b.room!.startAt,'Both remaining drivers get the same countdown')
      assert(a.room!.startAt>Date.now(),'Countdown starts in the future')
      console.log('PASS: stale loading acknowledgements rejected; two loaded drivers start after third leaves.')
    }),
    withLoadingRoom(2,async(drivers,server,port)=>{
      const [a,b]=drivers
      a.loaded()
      await until(()=>server.room().players.find(p=>p.id===a.id)?.loaded===true,'first driver loaded')
      const token=a.token,id=a.id
      a.disconnect()
      await until(()=>server.room().players.find(p=>p.id===id)?.connected===false,'loaded driver disconnects')
      b.loaded()
      await until(()=>server.room().players.every(p=>p.loaded),'second driver loaded while first is disconnected')
      assert.equal(server.room().phase,'loading')
      // Also catches a reconnect retaining an expired 10-second heartbeat age.
      await delay(10500)
      const reconnected=new Driver(port,'join',token);drivers.push(reconnected)
      await until(()=>reconnected.id===id,'token reconnect preserves driver identity')
      // Do not send loaded again: the existing engine sends it only once.
      await until(()=>reconnected.room?.phase==='race'&&b.room?.phase==='race','late loaded reconnect releases barrier')
      await delay(150)
      assert(server.room().players.every(p=>p.connected),'Late reconnect must not be immediately timed out')
      assert.equal(reconnected.room!.startAt,b.room!.startAt)
      assert.deepEqual(reconnected.errors,[])
      console.log('PASS: loaded driver reconnects after 10 seconds without another acknowledgement; shared countdown starts.')
    }),
    withLoadingRoom(2,async([a,b],server)=>{
      b.loaded()
      await until(()=>server.room().players.find(p=>p.id===b.id)?.loaded===true,'surviving driver loaded')
      a.send({type:'leave'})
      await until(()=>b.room?.phase==='lobby','one remaining driver returns to lobby')
      await until(()=>b.errors.length>0,'cancelled start explains insufficient drivers')
      assert.equal(server.room().players.length,1)
      assert.equal(server.room().hostId,b.id,'Remaining driver receives host role')
      assert(server.room().players.every(p=>!p.ready&&!p.loaded),'Cancelled start resets readiness')
      console.log('PASS: host leaving a two-player load returns the survivor to lobby with an explanation.')
    }),
    withLoadingRoom(3,async([a,b,c],server)=>{
      a.loaded();b.loaded()
      await until(()=>server.room().players.filter(p=>p.loaded).length===2,'two drivers loaded before disconnect')
      c.disconnect()
      await until(()=>server.room().players.find(p=>p.id===c.id)?.connected===false,'unloaded driver disconnects')
      assert.equal(server.room().phase,'loading','Reconnect window must be honored')
      await until(()=>a.room?.phase==='race'&&b.room?.phase==='race','expired loader removed and remaining drivers start',18000)
      assert.equal(server.room().players.length,2)
      assert(server.room().players.every(p=>p.connected&&p.loaded&&!p.dnf))
      assert.equal(a.room!.startAt,b.room!.startAt)
      assert.deepEqual(a.errors,[])
      assert.deepEqual(b.errors,[])
      console.log('PASS: expired disconnected loader does not strand the two loaded remaining drivers.')
    }),
  ])
  console.log('PASS: all LAN loading-barrier regressions over real WebSockets.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
