'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Pause, Play, RotateCcw, Flag, Home, TriangleAlert, Camera } from 'lucide-react'
import { RallyEngine, type Telemetry } from '@/lib/rally/engine'
import { formatTime, type RallySettings } from '@/lib/rally/save'
import type { Vehicle } from '@/lib/rally/vehicles'
import { RaceTelemetry, RaceStandings } from './race-telemetry'
import { GameDialog } from './game-panel'
import { withEnvironment, type Stage } from '@/lib/rally/stages'
import type { RunSave } from '@/lib/rally/save'
import { PhotoMode, LookOptions } from './photo-mode'
import { LOOK_DEFAULTS } from '@/lib/rally/orbit-camera'
import { audioSystem } from '@/lib/rally/audio-system'
import {cleanExploration,WORLD_LOCATIONS,type ExplorationSave} from '@/lib/rally/open-world-data'
import {WorldMap,ExplorationHUD} from './world-map'

export function RaceView({ externalPause=false, exploration, onExplorationSave, onWorldEvent, campaignCompleted = [], worldReturn, onSettings, lan, appearance, onGarage, settings, stage: selectedStage, bestTime, bestSplits, vehicle, resume, onAutosave, onQuit, onComplete, onNext, reward }: { exploration?:ExplorationSave;onExplorationSave?:(save:ExplorationSave)=>void;externalPause?:boolean;onWorldEvent?:(id:string,save:ExplorationSave)=>void;campaignCompleted?:string[];worldReturn?:boolean; onSettings?:(settings:RallySettings)=>void; lan?:import('@/lib/rally/lan/client').LanClient; appearance?:import('@/lib/rally/vehicle-options').Appearance;onGarage:()=>void; settings: RallySettings; stage: Stage; bestTime: number | null; bestSplits?:number[]; vehicle: Vehicle; resume?: RunSave; onAutosave: (snapshot: RunSave) => void; onQuit: () => void; onComplete: (time: number, stageId: string, splits:number[]) => void; onNext?:()=>void; reward?:number }) {
  const mount = useRef<HTMLDivElement>(null)
  const engine = useRef<RallyEngine | null>(null)
  const touchPointers = useRef(new Map<number, { code: string; source: string; button: HTMLButtonElement }>())
  const initialSettings = useRef(settings)
  const initialStage = useRef(withEnvironment(selectedStage, settings))
  const stage = initialStage.current
  const previousBest = useRef(bestTime)
  const runReward=useRef(reward??selectedStage.reward)
  const initialVehicle = useRef(vehicle)
  const initialResume = useRef(resume)
  const autosave = useRef(onAutosave)
  const explorationSave=useRef(onExplorationSave)
  explorationSave.current=onExplorationSave
  const [mapOpen,setMapOpen]=useState(false)
  const complete = useRef(onComplete)
  const [telemetry, setTelemetry] = useState<Telemetry>({ speed: 0, time: 0, progress: 0, checkpoint: 0, offRoad: false })
  const [paused, setPaused] = useState(!!resume)
  const [result, setResult] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [photo,setPhoto]=useState(false),[free,setFree]=useState(false)
  const [viewSettings,setViewSettings]=useState(settings)
  const changeSettings=(next:RallySettings)=>{setViewSettings(next);audioSystem.configure(next);engine.current?.configureLook(next.look??LOOK_DEFAULTS);onSettings?.(next)}
  const selectedVehicle = initialVehicle.current
  const releaseTouch = (pointerId: number) => {
    const held = touchPointers.current.get(pointerId)
    if (!held) return
    touchPointers.current.delete(pointerId)
    engine.current?.setInput(held.code, false, held.source)
    if (![...touchPointers.current.values()].some(other => other.button === held.button)) held.button.removeAttribute('data-pressed')
  }
  const releaseAllTouch = () => { for (const pointerId of touchPointers.current.keys()) releaseTouch(pointerId) }
  useEffect(() => {
    const clear = () => releaseAllTouch()
    const visibility = () => { if (document.visibilityState !== 'visible') clear() }
    const end = (event: PointerEvent) => releaseTouch(event.pointerId)
    window.addEventListener('pointerup', end, true)
    window.addEventListener('pointercancel', end, true)
    window.addEventListener('orientationchange', clear)
    window.screen.orientation?.addEventListener('change', clear)
    window.addEventListener('blur', clear)
    window.addEventListener('pagehide', clear)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pointerup', end, true)
      window.removeEventListener('pointercancel', end, true)
      window.removeEventListener('orientationchange', clear)
      window.screen.orientation?.removeEventListener('change', clear)
      window.removeEventListener('blur', clear); window.removeEventListener('pagehide', clear); document.removeEventListener('visibilitychange', visibility); clear() }
  }, [])
  const openMap=()=>{engine.current?.setPaused(true);setPaused(true);setMapOpen(true)}
  const closeMap=()=>{setMapOpen(false);setPaused(false)}
  const enterWorldEvent=(id:string)=>{const snapshot=engine.current?.explorationSnapshot();if(!snapshot||telemetry.speed>=7.2||!WORLD_LOCATIONS.some(l=>l.stageId===id&&Math.hypot(l.x-snapshot.position.x,l.z-snapshot.position.z)<35))return;onWorldEvent?.(id,snapshot)}
  useEffect(()=>{if(!stage.openWorld)return;const key=(e:KeyboardEvent)=>{if(e.code!=='KeyM'||e.repeat||photo||(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea')))return;e.preventDefault();if(mapOpen)closeMap();else if(!paused)openMap()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[stage.openWorld,mapOpen,paused,photo])
  useEffect(() => { complete.current = onComplete }, [onComplete])
  useEffect(() => {
    if (!mount.current) return
    try {
      engine.current = new RallyEngine(mount.current, initialSettings.current, setTelemetry, (time,splits) => { setResult(time); complete.current(time, initialStage.current.id,splits) }, () => setPaused(true), { exploration, onExplorationSave:save=>explorationSave.current?.(save), onView:(photo,free)=>{setPhoto(photo);setFree(free)}, lan, appearance, bestSplits, stage: initialStage.current, vehicle: selectedVehicle, resume: initialResume.current, onAutosave: snapshot => autosave.current({ stageId: initialStage.current.id, ...snapshot }), onContextLost: () => setError(true) })
      engine.current.configureLook(initialSettings.current.look??LOOK_DEFAULTS)
      if(!lan&&initialStage.current.campaign?.order===0&&!initialResume.current)engine.current.ignite()
    } catch { setError(true) }
    return () => { releaseAllTouch(); engine.current?.dispose(); engine.current = null }
  }, [])
  useEffect(() => { engine.current?.setPaused(paused||externalPause) }, [paused,externalPause])
  useEffect(() => { if (paused || photo || result !== null) releaseAllTouch() }, [paused,photo,result])
  useEffect(() => { audioSystem.configure(settings) }, [settings.volume,settings.muted,settings.musicVolume,settings.engineVolume,settings.effectsVolume])
  useEffect(() => { audioSystem.setScene(result===null?'race':'results') }, [result])
  const restart = () => { engine.current?.reset(); autosave.current({stageId:stage.id,time:0,checkpoint:0,condition:100,launchTime:0}); setResult(null); setPaused(false); engine.current?.setPaused(false) }
  const touch = (code: string, label: string, icon: React.ReactNode) => <button className="touch-button" data-drive={code} aria-label={label} onContextMenu={event => event.preventDefault()} onPointerDown={event => { if(event.pointerType!=='touch'&&event.button!==0)return;event.preventDefault();event.stopPropagation();const pointerId=event.pointerId;if(touchPointers.current.has(pointerId))return;const source=`touch-${pointerId}`;touchPointers.current.set(pointerId,{code,source,button:event.currentTarget});event.currentTarget.setAttribute('data-pressed','');engine.current?.setInput(code,true,source);try{event.currentTarget.setPointerCapture(pointerId)}catch{/* Window-level cleanup and lifecycle handlers remain as fallback. */} }} onPointerMove={event => {
      const held = touchPointers.current.get(event.pointerId)
      if (!held || (held.code !== 'KeyA' && held.code !== 'KeyD')) return
      const target = document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('button[data-drive]')
      const next = target?.dataset.drive
      if (!target || (next !== 'KeyA' && next !== 'KeyD') || next === held.code) return
      releaseTouch(event.pointerId)
      touchPointers.current.set(event.pointerId,{...held,code:next,button:target})
      target.setAttribute('data-pressed','')
      engine.current?.setInput(next,true,held.source)
    }} onPointerUp={event => {event.preventDefault();releaseTouch(event.pointerId)}} onPointerCancel={event => releaseTouch(event.pointerId)} onLostPointerCapture={event => releaseTouch(event.pointerId)}>{icon}</button>
  return <main className={`race-screen driving-hud ${stage.openWorld?'free-roam-screen':''} ${photo?'photo-active':''} ${settings.detailedHUD?'detailed-hud':'minimal-hud'} ${telemetry.time>6?'stage-name-hidden':''} ${telemetry.camera?.startsWith('cockpit')?'cockpit-hud':''}`}><div className="race-canvas" ref={mount} /><header className="race-header"><div><span className="card-eyebrow">{stage.chapterName} / {stage.region}</span><h1>{stage.name}</h1></div><div className="race-timing"><span>STAGE TIME</span><strong>{formatTime(telemetry.time)}</strong></div><button className="pause-control camera-control" onClick={() => engine.current?.cycleCamera()} aria-label="Switch camera"><Camera size={19}/></button><button className="pause-control" onClick={() => engine.current?.recover()} aria-label="Recover to last checkpoint"><RotateCcw size={19} /></button><button className="pause-control" onClick={() => setPaused(true)} aria-label="Pause race"><Pause size={20} /></button></header><div className="stage-progress"><div style={{ width: `${telemetry.progress * 100}%` }} /></div><div className="checkpoint-info"><Flag size={16} /><span>CHECKPOINT <strong>{telemetry.checkpoint} / {stage.gates.length}</strong></span></div>{telemetry.offRoad && !paused && <div className="offroad-hint"><TriangleAlert size={15} /> OFF ROAD — FIND THE {stage.surface.toUpperCase()}</div>}<div className="speedometer"><div className="speedometer-label">{selectedVehicle.name}</div><div><strong>{Math.round(telemetry.speed)}</strong><span>KM/H</span></div><div className="rev-meter"><i style={{ width: `${Math.min(100, (telemetry.rpm ?? 850) / 75)}%` }} /></div><span className="gear-label">{telemetry.gear ?? 'N'} <small>GEAR</small><span>{telemetry.surface?.toUpperCase() ?? stage.surface.toUpperCase()}</span></span></div><div className="race-key-hints"><span><kbd>W A S D</kbd> DRIVE</span><span><kbd>SPACE</kbd> HANDBRAKE</span><span><kbd>C</kbd> CAMERA</span><span><kbd>R</kbd> RECOVER</span></div><div className="touch-controls" data-size={settings.touchSize} data-layout={settings.touchLayout} style={{opacity:settings.touchOpacity ?? .82}}><div>{touch('KeyA', 'Steer left', <ArrowLeft />)}{touch('KeyD', 'Steer right', <ArrowRight />)}</div><div>{touch('Space', 'Handbrake', <span>HB</span>)}{touch('KeyS', 'Brake or reverse', <span className="pedal-face brake-face" aria-hidden="true"/>)}{touch('KeyW', 'Accelerate', <span className="pedal-face gas-face" aria-hidden="true"/>)}</div></div>
    {!photo&&!paused&&result===null&&<div className="view-actions"><button onClick={()=>engine.current?.toggleFree()} aria-pressed={free}>{free?'EXIT FREE-LOOK':'FREE-LOOK · F'}</button>{free&&<button onClick={()=>engine.current?.resetLook()}>RESET VIEW</button>}<button disabled={!!lan} title={lan?'Photo Mode is unavailable in live LAN races.':'Photo Mode · P'} onClick={()=>engine.current?.setPhoto(true)}>PHOTO · P</button></div>}
    {free&&!photo&&!paused&&<p className="free-look-hint">FREE-LOOK · MOVE MOUSE / DRAG SCENE · F TO EXIT</p>}
    {photo&&engine.current&&<PhotoMode engine={engine.current} onClose={()=>engine.current?.setPhoto(false)}/>}
    {stage.openWorld&&!photo&&!paused&&<ExplorationHUD save={telemetry.exploration??cleanExploration(exploration)} speed={telemetry.speed} completed={campaignCompleted} onMap={openMap} onEvent={enterWorldEvent} onService={id=>engine.current?.serviceWorld(id)}/>}
    {mapOpen&&<WorldMap save={telemetry.exploration??cleanExploration(exploration)} onClose={closeMap} onDestination={id=>{engine.current?.setDestination(id);setTelemetry(previous=>({...previous,exploration:engine.current?.explorationSnapshot()}))}}/>}
    <RaceTelemetry data={telemetry} redline={selectedVehicle.redline} gates={stage.gates.length} weather={stage.weather} detailed={!stage.openWorld&&settings.detailedHUD}/>
    <div className="rally-status"><span>{stage.timeOfDay?.toUpperCase()} · {stage.weather}</span><span>{telemetry.camera?.toUpperCase() ?? "CHASE"} CAM</span><span>CONDITION {Math.round(telemetry.condition ?? 100)}%</span></div>
    {telemetry.launch && !paused && result === null && <div className="rally-launch" role="status">{telemetry.launch === 'ENGINE OFF' ? <button className="solid-button" onClick={() => engine.current?.ignite()}>START ENGINE <small>ENTER / THROTTLE</small></button> : <><strong>{telemetry.launch}</strong><small>{['3','2','1'].includes(telemetry.launch) ? 'HOLD POSITION' : 'ODYSSEY / STAGE START'}</small></>}</div>}
    {telemetry.notice && !paused && result === null && <div className="rally-notice" role="status">{telemetry.notice}</div>}
    {paused && !photo && !mapOpen && result === null && <GameDialog title="Paused" eyebrow={`${stage.name} / PAUSED`} onClose={() => setPaused(false)}><p className="dialog-intro">{lan?"Local controls paused. The shared race clock and other drivers continue.":"The road will be right where you left it."}</p><div className="pause-music"><label>MUSIC VOLUME <input aria-label="Pause music volume" type="range" min="0" max="100" value={viewSettings.musicVolume??45} onChange={e=>changeSettings({...viewSettings,musicVolume:Number(e.target.value)})}/></label><button onClick={()=>changeSettings({...viewSettings,musicVolume:viewSettings.musicVolume===0?45:0})}>{viewSettings.musicVolume===0?'UNMUTE MUSIC':'MUTE MUSIC'}</button></div><LookOptions value={viewSettings.look} onChange={look=>changeSettings({...viewSettings,look})}/><div className="pause-actions"><button className="outline-button" disabled={!!lan} onClick={()=>engine.current?.setPhoto(true)}>{lan?'PHOTO MODE UNAVAILABLE IN LIVE LAN':'PHOTO MODE'}</button><button className="solid-button" onClick={() => setPaused(false)}>{stage.openWorld?'RESUME EXPLORING':'RESUME RALLY'} <Play size={17} /></button>{!lan&&!stage.openWorld&&<button className="outline-button" onClick={restart}>RESTART STAGE <RotateCcw size={17} /></button>}<button className="outline-button" onClick={onQuit}>BACK TO MAIN MENU <Home size={17} /></button></div></GameDialog>}
    {result !== null && !lan && <GameDialog title="Stage complete" eyebrow={`${stage.name} / STAGE COMPLETE`} onClose={onQuit}><p className="dialog-intro">{stage.campaign?.afterStory??'All gates cleared. Your time and rewards are saved.'}</p><div className="result-route"><Flag size={26}/><span>{stage.region}<small>{(stage.length/1000).toFixed(1)} KM · {selectedVehicle.name}</small></span></div><div className="result-time"><span>YOUR STAGE TIME</span><strong>{formatTime(result)}</strong>{(!previousBest.current || result <= previousBest.current) && <span className="record-label">PERSONAL BEST</span>}</div><p className="result-reward">BEST {formatTime(Math.min(result,previousBest.current??result))} · +{runReward.current} CR{stage.campaign ? stage.campaign.order===11?' · JOURNEY COMPLETE':' · NEXT STORY STAGE UNLOCKED':''}</p><RaceStandings race={telemetry.race}/><div className="pause-actions"><button className="outline-button" onClick={onGarage}>GARAGE / PREPARE VEHICLE</button>{onNext&&<button className="solid-button" onClick={onNext}>{worldReturn?'RETURN TO FREE ROAM':stage.campaign?.order===11?'THE FINAL PAGE':'NEXT STAGE'} <ArrowRight size={17}/></button>}<button className="solid-button" onClick={restart}>GO AGAIN <RotateCcw size={17} /></button><button className="outline-button" onClick={onQuit}>{worldReturn?'RETURN TO FREE ROAM':'CONTINUE YOUR JOURNEY'} <ArrowRight size={17} /></button></div></GameDialog>}
    {result!==null&&lan&&<div className="lan-finished" role="status">FINISHED · {formatTime(result)} · Waiting for other drivers. <button onClick={onQuit}>LEAVE RACE</button></div>}
    {error && <GameDialog title="A SMALL ROADBLOCK." onClose={onQuit}><p className="dialog-intro">Your browser could not start WebGL. Try enabling hardware acceleration or opening this rally in a recent browser.</p><button className="solid-button" onClick={onQuit}>BACK TO MENU <Home size={17} /></button></GameDialog>}
  </main>
}
