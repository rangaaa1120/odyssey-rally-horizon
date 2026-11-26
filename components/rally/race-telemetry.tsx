'use client'

import type { Telemetry } from '@/lib/rally/engine'
import type { RaceTiming } from '@/lib/rally/rally-ai'
import { formatTime } from '@/lib/rally/save'

export function RaceTelemetry({data:t,redline,gates,weather,detailed=false}:{data:Telemetry;redline:number;gates:number;weather:string;detailed?:boolean}){
  const race=t.race,percent=(n=0)=>`${Math.max(0,Math.min(100,n*100))}%`
  if(!detailed)return <aside className="minimal-instruments" aria-label="Driving instruments"><div><strong>{Math.round(t.speed)}</strong><small>KM/H</small><b aria-label="Current gear">{t.gear??'N'}</b></div>{race&&race.standings.length>1&&<span>POS {race.position}/{race.standings.length}</span>}</aside>
  return <aside className="race-telemetry" aria-label="Live rally telemetry">
    <div className="telemetry-position"><span>POSITION <strong>{race?.position??1}<small>/{race?.standings.length??5}</small></strong></span><span>AHEAD <b>{race?.ahead==null?'—':`${Math.round(race.ahead)} m`}</b></span><span>BEHIND <b>{race?.behind==null?'—':`${Math.round(race.behind)} m`}</b></span></div>
    <div className="telemetry-instruments"><div className="telemetry-speed"><strong>{Math.round(t.speed)}</strong><span>KM/H</span><b>{t.gear??'N'}</b><small>GEAR</small></div><div className="telemetry-rpm"><i style={{width:percent((t.rpm??0)/redline)}}/></div><div className="telemetry-engine"><span>{Math.round(t.rpm??0)} RPM</span><span>{t.surface??'READY'} · {Math.round(t.condition??100)}%</span></div></div>
    <div className="telemetry-compact-split"><span>SECTOR {Math.min(gates,t.checkpoint+1)}</span><b>Δ {race?.delta==null?"—":`${race.delta>0?"+":""}${race.delta.toFixed(2)}s`}</b></div>
    <div className="telemetry-inputs"><label>THR <span><i style={{width:percent(t.throttle)}}/></span></label><label>BRK <span><i style={{width:percent(t.brake)}}/></span></label><label className="steering-meter">STR <span><i style={{left:percent(((t.steering??0)+1)/2)}}/></span></label></div>
    <dl className="telemetry-detail"><div><dt>SECTOR {Math.min(gates,t.checkpoint+1)}/{gates}</dt><dd>{race&&race.sectorTime===null?'—':formatTime(race?.sectorTime??t.time)}</dd></div><div><dt>LAST SPLIT</dt><dd>{race?.split==null?'—':formatTime(race.split)}</dd></div><div><dt>DELTA <small>{race?.reference}</small></dt><dd className={(race?.delta??0)>0?'delta-behind':'delta-ahead'}>{race?.delta==null?'—':`${race.delta>0?'+':''}${race.delta.toFixed(2)} s`}</dd></div><div><dt>CHASSIS</dt><dd>{t.grounded===false?'AIRBORNE':'GROUNDED'}</dd></div><div><dt>LATERAL SLIP</dt><dd>{(t.slip??0).toFixed(1)} m/s</dd></div><div><dt>DRIVEN WHEELSPIN</dt><dd>{Math.round((t.wheelspin??0)*100)}%</dd></div><div><dt>WEATHER</dt><dd>{weather}</dd></div></dl>
    <ol className="telemetry-order" aria-label="Live road order">{race?.standings.map(r=><li key={r.id} className={r.id==='player'?'is-player':''}><b>{r.position}</b><span>{r.name}</span><small>{r.finish!==null?formatTime(r.finish):`CP ${r.checkpoint}/${gates}`}</small></li>)}</ol>
    <small className="telemetry-note">NON-CONTACT RALLY · GAPS IN ROAD METRES</small>
  </aside>
}

export function RaceStandings({race}:{race?:RaceTiming}){
  if(!race)return null
  return <section className="race-standings"><h3>{race.settled?'FINAL CLASSIFICATION':'LIVE CLASSIFICATION'} <small>{race.settled?'ALL FINISHED':'OPPONENTS STILL ON STAGE'}</small></h3><ol>{race.standings.map(r=><li key={r.id} className={r.id==='player'?'is-player':''}><b>{r.position}</b><span>{r.name}<small>{r.vehicle||'YOUR SELECTED VEHICLE'}{r.personality&&` · ${r.personality}`}</small></span><strong>{r.finish===null?'RUNNING':formatTime(r.finish)}</strong></li>)}</ol><p>Finish times are recorded only after all checkpoints are cleared.</p></section>
}
