'use client'
import './lan.css'
import {useEffect,useRef,useState} from 'react'
import dynamic from 'next/dynamic'
import {LanClient} from '@/lib/rally/lan/client'
import {LAN_PORT,type LanRoom} from '@/lib/rally/lan/protocol'
import {STAGES,getStage} from '@/lib/rally/stages'
import {CAMPAIGN_STAGES} from '@/lib/rally/campaign-data'
import {getVehicle,tunedVehicle} from '@/lib/rally/vehicles'
import {cleanAppearance} from '@/lib/rally/vehicle-options'
import {formatTime,type SaveData} from '@/lib/rally/save'
import {audioSystem} from '@/lib/rally/audio-system'
const RaceView=dynamic(()=>import('./race-view').then(m=>m.RaceView),{ssr:false})
const VehiclePreview=dynamic(()=>import('./vehicle-preview').then(m=>m.VehiclePreview),{ssr:false})
const nothing=()=>{}
export function LanStandings({room,id}:{room:LanRoom;id:string}){
  const players=[...room.players].sort((a,b)=>Number(a.dnf)-Number(b.dnf)||(a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.checkpoint-a.checkpoint||b.distance-a.distance))
  const leader=players[0]
  return <ol className="lan-standings" aria-label="LAN live standings">{players.map((p,i)=>{
    const gate=Math.min(p.checkpoint,leader.checkpoint)-1,gap=p.finish!==null&&leader.finish!==null?p.finish-leader.finish:gate>=0?p.splits[gate]-leader.splits[gate]:null
    return <li key={p.id}><strong>{i+1}. {p.name}{p.id===id?' (YOU)':''}{p.bot?' · AI':''}</strong><span>{p.dnf?'DNF':!p.connected?'RECONNECTING':p.finish!==null?formatTime(p.finish):`CP ${p.checkpoint} · ${Math.round(p.distance)} m`}</span><small>{p.id===leader.id?'LEADER':gap===null?'—':`${gap>=0?'+':''}${gap.toFixed(2)}s at shared gate`}</small></li>
  })}</ol>
}
export function Multiplayer({save,onBack}:{save:SaveData;onBack:()=>void}){
  const [address,setAddress]=useState(''),[port,setPort]=useState(String(LAN_PORT)),[name,setName]=useState('Driver'),[pin,setPin]=useState(''),[error,setError]=useState(''),[,refresh]=useState(0)
  const clientRef=useRef<LanClient|null>(null),[client,setClient]=useState<LanClient|null>(null)
  useEffect(()=>()=>clientRef.current?.close(),[])
  useEffect(()=>client?.subscribe(()=>refresh(n=>n+1)),[client])
  const connect=(mode:'host'|'join')=>{
    try{setError('');clientRef.current?.close();const next=new LanClient(address,Number(port),{mode,pin:pin.trim(),name:name.trim()||'Driver',vehicleId:save.selectedVehicleId,appearance:cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)});clientRef.current=next;setClient(next);next.connect()}catch(e){setError((e as Error).message)}
  }
  const leave=()=>{client?.close();clientRef.current=null;setClient(null);setError('')}
  const room=client?.room,isHost=room?.hostId===client?.id
  useEffect(()=>{audioSystem.setScene(room?.phase==='results'?'results':room?.phase==='race'||room?.phase==='loading'?'race':'menu')},[room?.phase])
  if(client&&room&&(room.phase==='loading'||room.phase==='race'))return <>
    <RaceView key={room.raceId} lan={client} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} onGarage={nothing} settings={{...save.settings,...room.config}} stage={getStage(room.config.stageId)} bestTime={null} vehicle={tunedVehicle(save.selectedVehicleId,save.upgrades[save.selectedVehicleId],save.setups[save.selectedVehicleId])} onAutosave={nothing} onComplete={nothing} onQuit={leave}/>
    <aside className="lan-status">LAN · NON-CONTACT · {client.healthy?'CONNECTED':'RECONNECTING'}</aside>
    {client.error&&<div className="lan-connection" role="alert">{client.error}<button onClick={leave}>LEAVE RACE</button></div>}
  </>
  return <main className="lan-screen"><section className="lan-panel"><header><span className="card-eyebrow">ODYSSEY / LOCAL NETWORK</span><h1>{room?.phase==='results'?'RALLY RESULTS':'MULTIPLAYER'}</h1></header>
    {(!room||room.phase==='lobby')&&<div className="lan-vehicle-preview"><VehiclePreview id={save.selectedVehicleId} color={save.settings.color} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} vehicle={tunedVehicle(save.selectedVehicleId,save.upgrades[save.selectedVehicleId],save.setups[save.selectedVehicleId])} reducedMotion={save.settings.reducedMotion} volume={0}/></div>}
    {!client&&<><p>Up to four drivers on the same Wi-Fi or hotspot. Run the supplied LAN server on a PC first, then enter its address and room code below. The APK joins a server; it does not run one.</p><p className="lan-help">PC server: <code>Start-LAN-Server.cmd</code> or <code>node lan-server/server.cjs</code> · Keep it running. HOST creates the room on that server; JOIN enters it. Use a trusted private network—LAN traffic is unencrypted.</p><div className="lan-fields"><label>PLAYER NAME<input aria-label="Player name" maxLength={20} value={name} onChange={e=>setName(e.target.value)}/></label><label>SERVER LAN IPv4<input aria-label="Server LAN address" placeholder="192.168.1.20" value={address} onChange={e=>setAddress(e.target.value)} autoCapitalize="none"/></label><label>PORT<input aria-label="LAN port" inputMode="numeric" value={port} onChange={e=>setPort(e.target.value)}/></label><label>ROOM CODE<input aria-label="Room code" maxLength={64} value={pin} onChange={e=>setPin(e.target.value)} autoCapitalize="none"/></label></div><p>Vehicle: {getVehicle(save.selectedVehicleId).name} · current garage build and appearance. Change vehicles in the garage before joining.</p><div className="pause-actions"><button className="solid-button" onClick={()=>connect('host')}>HOST RACE</button><button className="outline-button" onClick={()=>connect('join')}>JOIN RACE</button><button className="outline-button" onClick={onBack}>BACK TO MENU</button></div></>}
    {client&&!room&&<><p>Connecting to {client.address}:{client.port}…</p><button className="outline-button" onClick={leave}>CANCEL CONNECTION</button></>}
    {client&&room&&<>
      <p>SERVER {room.addresses.join(' / ')||client.address} : {room.port} · {client.connected?'CONNECTED':'DISCONNECTED'} · {isHost?'YOU ARE HOST':'HOST: '+room.players.find(p=>p.id===room.hostId)?.name}</p>
      {room.phase==='results'?<><LanStandings room={room} id={client.id}/><p>Server-verified gate order and elapsed times. LAN races do not overwrite your single-player run or progression.</p><div className="pause-actions">{isHost&&<button className="solid-button" onClick={()=>client.rematch()}>REMATCH / RETURN TO LOBBY</button>}<button className="outline-button" onClick={leave}>EXIT ROOM</button></div></>:<>
        <ul className="lan-roster">{room.players.map(p=><li key={p.id}><strong>{p.name}{p.id===room.hostId?' · HOST':''}</strong><span>{getVehicle(p.vehicleId).name}</span><span>{!p.connected?'RECONNECTING':p.ready?'READY':'NOT READY'}</span></li>)}</ul>
        <div className="lan-fields"><label>STAGE<select aria-label="LAN stage" disabled={!isHost} value={room.config.stageId} onChange={e=>client.configure({...room.config,stageId:e.target.value})}>{[...STAGES,...CAMPAIGN_STAGES].map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>WEATHER<select aria-label="LAN weather" disabled={!isHost} value={room.config.weather} onChange={e=>client.configure({...room.config,weather:e.target.value as any})}>{['stage','clear','cloudy','rain','heavy-rain','mist','dust'].map(v=><option key={v}>{v}</option>)}</select></label><label>TIME OF DAY<select aria-label="LAN time of day" disabled={!isHost} value={room.config.timeOfDay} onChange={e=>client.configure({...room.config,timeOfDay:e.target.value as any})}>{['stage','morning','noon','sunset','night'].map(v=><option key={v}>{v}</option>)}</select></label><label>AI OPPONENTS<select aria-label="LAN AI" disabled={!isHost} value={room.config.ai?room.config.difficulty:'off'} onChange={e=>client.configure({...room.config,ai:e.target.value!=='off',difficulty:e.target.value==='off'?'normal':e.target.value as any})}>{['off','easy','normal','hard'].map(v=><option key={v}>{v}</option>)}</select></label></div>
        <p>Stage / option changes clear readiness. Cars race non-contact; roadside collisions remain active. Clock continues during local pauses. Disconnections have a 15-second reconnect window.</p><div className="pause-actions"><button className="solid-button" disabled={!client.connected} onClick={()=>client.setReady(!client.me?.ready)}>{client.me?.ready?'NOT READY':'READY UP'}</button>{isHost&&<button className="solid-button" disabled={room.players.length<2||room.players.some(p=>!p.connected||!p.ready)} onClick={()=>client.start()}>START EVENT</button>}<button className="outline-button" onClick={leave}>LEAVE LOBBY</button></div>
      </>}
    </>}
    {(error||client?.error)&&<p role="alert" className="lan-error">{error||client?.error}</p>}
  </section></main>
}
