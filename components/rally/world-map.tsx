'use client'
import {useMemo,useRef,useState} from 'react'
import {REGIONS,WORLD_ROADS,WORLD_LOCATIONS,navigateWorld,regionAt,type ExplorationSave} from '@/lib/rally/open-world-data'
import {getStage} from '@/lib/rally/stages'
import {campaignUnlocked} from '@/lib/rally/campaign-data'
import {GameDialog} from './game-panel'

const roadLines=WORLD_ROADS.map(road=>({road,points:road.points.map(p=>`${p.x},${p.z}`).join(' ')}))
export function WorldMap({save,onDestination,onClose}:{save:ExplorationSave;onDestination:(id:string|null)=>void;onClose:()=>void}){
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,z:0}),drag=useRef<{x:number;y:number;px:number;pz:number}|null>(null)
 const destination=WORLD_LOCATIONS.find(l=>l.id===save.destination),route=useMemo(()=>destination?navigateWorld(save.position,destination,save.roads):null,[destination,save.position,save.roads])
 const size=4400/zoom,x=pan.x-size/2,z=pan.z-size/2,known=new Set(save.discovered)
 return <GameDialog title="YOUR WILDERNESS." eyebrow="WORLD MAP / EXPLORATION PAUSED" onClose={onClose} className="world-map-dialog">
  <div className="world-map-toolbar"><span>{save.discovered.length} discoveries · {save.roads.length}/{WORLD_ROADS.length} roads mapped</span><button onClick={()=>setZoom(v=>Math.min(5,v*1.4))} aria-label="Zoom in">+</button><button onClick={()=>setZoom(v=>Math.max(1,v/1.4))} aria-label="Zoom out">−</button><button onClick={()=>setPan({x:save.position.x,z:save.position.z})}>FIND CAR</button></div>
  <svg className="world-map" viewBox={`${x} ${z} ${size} ${size}`} role="img" aria-label="Interactive world map. Drag to pan; select a discovered destination below." onPointerDown={e=>{if(e.target!==e.currentTarget&&!(e.target instanceof SVGElement))return;drag.current={x:e.clientX,y:e.clientY,px:pan.x,pz:pan.z};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(!drag.current)return;const scale=size/e.currentTarget.getBoundingClientRect().width;setPan({x:drag.current.px-(e.clientX-drag.current.x)*scale,z:drag.current.pz-(e.clientY-drag.current.y)*scale})}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
   <rect x="-2400" y="-2400" width="4800" height="4800" fill="#273d39"/>
   <path d="M-2400 1740Q-600 1650 2400 1810V2400H-2400Z" fill="#46646a"/>
   {REGIONS.map(r=><g key={r.id}><circle cx={r.x} cy={r.z} r="630" fill={r.color} opacity=".12"/><text x={r.x} y={r.z-220} fill="#d9deca" textAnchor="middle" fontSize="66">{r.name}</text></g>)}
   {roadLines.filter(({road})=>save.roads.includes(road.id)).map(({road,points})=><polyline key={road.id} points={points} fill="none" stroke={road.hidden?'#a6b69b':'#9d9e89'} strokeWidth={road.hidden?12:18} strokeDasharray={road.hidden?'24 20':undefined} strokeLinecap="round"/>)}
   {route&&<polyline points={route.points.map(p=>`${p.x},${p.z}`).join(' ')} fill="none" stroke="#e8c185" strokeWidth="20" strokeLinecap="round"/>}
   {WORLD_LOCATIONS.filter(l=>known.has(l.id)).map(l=><g key={l.id}><circle cx={l.x} cy={l.z} r={l.id===save.destination?31:19} fill={l.kind==='event'||l.kind==='trial'?'#cb875b':l.kind==='service'?'#94c2b2':'#e7d6a4'} stroke="#1f342f" strokeWidth="7"/><title>{l.name}</title></g>)}
   <g transform={`translate(${save.position.x} ${save.position.z}) rotate(${-save.position.heading*180/Math.PI})`}><path d="M0 -46L25 30L0 18L-25 30Z" fill="#f7f3d9" stroke="#263b36" strokeWidth="8"/></g>
  </svg>
  <p className="world-map-key">Drag to pan · Pale roads: explored · Dashed: hidden trails · Gold: actual road route · Teal: service · Orange: rally events</p>
  <label className="world-destination">DESTINATION <select aria-label="World destination" value={save.destination??''} onChange={e=>onDestination(e.target.value||null)}><option value="">Explore without a route</option>{WORLD_LOCATIONS.filter(l=>known.has(l.id)).map(l=><option key={l.id} value={l.id}>{l.name} · {l.kind}</option>)}</select></label>
  {destination&&<p>{route?`${(route.distance/1000).toFixed(1)} km along connected roads. Leave the road only at the destination marker.`:'No mapped connection yet. Explore the nearby trails.'} {destination.description}</p>}
  <div className="exploration-objectives"><span>Six horizons: {WORLD_LOCATIONS.filter(l=>l.kind==='viewpoint'&&known.has(l.id)).length}/6</span><span>Family album: {WORLD_LOCATIONS.filter(l=>l.kind==='memory'&&known.has(l.id)).length}/3</span><span>Challenges completed: {save.completed.filter(id=>['all-viewpoints','family-memories','six-regions'].includes(id)).length}/3</span></div>
  <button className="solid-button" onClick={onClose}>BACK TO THE OPEN ROAD</button>
 </GameDialog>
}

export function ExplorationHUD({save,speed,completed,onMap,onEvent,onService}:{save:ExplorationSave;speed:number;completed:string[];onMap:()=>void;onEvent:(id:string)=>void;onService:(id:string)=>void}){
 const [navVisible,setNavVisible]=useState(true),p=save.position,region=regionAt(p.x,p.z),destination=WORLD_LOCATIONS.find(l=>l.id===save.destination)
 // Replan only after moving 20 m; the route is a graph search, not a per-render task.
 const route=useMemo(()=>destination?navigateWorld(p,destination,save.roads):null,[destination,Math.floor(p.x/20),Math.floor(p.z/20),save.roads.join(',')])
 const near=WORLD_LOCATIONS.filter(l=>Math.hypot(p.x-l.x,p.z-l.z)<35),stopped=speed<7.2
 return <>
  <section className="exploration-compass"><span>{region.name}</span><button onClick={onMap}>WORLD MAP · M</button><button aria-label="Toggle navigation" onClick={()=>setNavVisible(v=>!v)}>{navVisible?'HIDE NAV':'SHOW NAV'}</button>{navVisible&&<small>{destination?`${destination.name} · ${route?(route.distance/1000).toFixed(1)+' km by road':'EXPLORE TO CONNECT'}`:'NO TIMER · FOLLOW YOUR OWN ROAD'}</small>}</section>
  {navVisible&&<svg className="world-minimap" viewBox={`${p.x-180} ${p.z-180} 360 360`} role="img" aria-label="Local road navigation">
   <rect x={p.x-180} y={p.z-180} width="360" height="360" fill="#18352c" opacity=".6"/>
   {roadLines.filter(({road})=>save.roads.includes(road.id)).map(({road,points})=><polyline key={road.id} points={points} fill="none" stroke="#b5b69e" strokeWidth="4"/>)}
   {route&&<polyline points={route.points.map(p=>`${p.x},${p.z}`).join(' ')} fill="none" stroke="#f2c48d" strokeWidth="5"/>}
   {WORLD_LOCATIONS.filter(l=>save.discovered.includes(l.id)).map(l=><circle key={l.id} cx={l.x} cy={l.z} r="5" fill="#d5a56b"/>)}
   <path transform={`translate(${p.x} ${p.z}) rotate(${-p.heading*180/Math.PI})`} d="M0 -12L7 8L0 4L-7 8Z" fill="#fff8e3"/>
  </svg>}
  {near.length>0&&<aside className="world-nearby"><span>NEARBY · {stopped?'READY TO EXPLORE':'STOP TO INTERACT'}</span>{near.slice(0,3).map(l=>{const stage=l.stageId?getStage(l.stageId):null,unlocked=!stage||campaignUnlocked(stage,completed);return <div key={l.id}><strong>{l.name}</strong>{l.stageId?<button disabled={!stopped||!unlocked} onClick={()=>onEvent(l.stageId!)}>{unlocked?'ENTER '+(l.kind==='trial'?'TIME TRIAL':'RALLY'):'CAMPAIGN LOCKED'}</button>:l.kind==='service'?<button disabled={!stopped} onClick={()=>onService(l.id)}>SERVICE VEHICLE</button>:<small>{l.description}</small>}</div>})}</aside>}
 </>
}
