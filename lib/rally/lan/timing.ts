import type {RaceTiming,Standing} from '../rally-ai'
import {getVehicle} from '../vehicles'
import type {LanClient} from './client'
// Only called with the existing 10 Hz telemetry publication, never in the physics loop.
export function lanTiming(client:LanClient):RaceTiming{
  const room=client.room!,me=client.me!
  const standings:Standing[]=room.players.map(p=>({id:p.id===client.id?'player':p.id,name:p.name+(p.dnf?' · DNF':!p.connected?' · LOST':''),vehicle:getVehicle(p.vehicleId).name,personality:p.bot?'AI':'LAN',distance:p.distance,checkpoint:p.checkpoint,time:p.finish??client.elapsed,finish:p.finish,position:0}))
  standings.sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.checkpoint-a.checkpoint||b.distance-a.distance)
  standings.forEach((p,i)=>p.position=i+1)
  const at=standings.findIndex(p=>p.id==='player'),gate=me.checkpoint-1,split=me.splits[gate]??null
  let reference=Infinity
  for(const p of room.players)if(p.id!==me.id&&p.splits[gate]!==undefined)reference=Math.min(reference,p.splits[gate])
  return {standings,position:at+1,ahead:at>0?Math.max(0,standings[at-1].distance-me.distance):null,behind:at<standings.length-1?Math.max(0,me.distance-standings[at+1].distance):null,split,delta:split!==null&&Number.isFinite(reference)?split-reference:null,reference:'LAN AT SAME GATE',sectorTime:client.elapsed-(split??0),settled:room.phase==='results'}
}
