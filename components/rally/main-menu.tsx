'use client'

import { ArrowUpRight, ArrowRight, Flag, Trophy, CarFront, Wrench, SlidersHorizontal, Info, Mountain, Sun, ChevronRight, LockKeyhole, Volume2, VolumeX, Keyboard, CircleHelp, Gauge, Route, UserRound } from 'lucide-react'
import dynamic from 'next/dynamic'
const MenuScene=dynamic(()=>import('./menu-scene').then(m=>m.MenuScene),{ssr:false})
import {cleanAppearance} from '@/lib/rally/vehicle-options'
import { formatTime, type SaveData } from '@/lib/rally/save'
import type { Vehicle } from '@/lib/rally/vehicles'
import { getStage, withEnvironment } from '@/lib/rally/stages'

export type Panel = 'cars' | 'career' | 'garage' | 'settings' | 'credits' | 'controls' | null
export function MainMenu({ onFreeRoam, onMultiplayer, paused, onNew, onStart, onOdyssey, onCampaign, onPanel, save, muted, onMute, selectedVehicle }: { onFreeRoam:()=>void; onMultiplayer:()=>void; paused:boolean; onNew:()=>void; onStart: () => void; onOdyssey:()=>void; onCampaign:()=>void; onPanel: (panel: Panel) => void; save: SaveData; muted: boolean; onMute: () => void; selectedVehicle: Vehicle }) {
  const stage = withEnvironment(getStage(save.activeStageId), save.settings)
  return (
    <main className="main-menu cinematic-menu">
      <MenuScene vehicle={selectedVehicle} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} color={save.settings.color} high={save.settings.quality==="high"} reducedMotion={!!save.settings.reducedMotion} paused={paused}/>
      <div className="menu-shade" />
      <header className="game-header">
        <a href="/" className="studio-mark" aria-label="Odyssey home"><span className="speed-mark"><i /><i /><i /></span> ODYSSEY <span className="studio-divider" /> <span className="header-edition">RALLY SERIES</span></a>
        <div className="driver-profile"><span className="driver-copy"><strong>{save.campaign.completed.length} / 12 ODYSSEY STAGES</strong><span>{save.credits} CR · {save.runs} rallies</span></span><span className="driver-avatar"><UserRound size={19} /></span></div>
      </header>

      <section className="menu-main">
        <div className="title-block"><div className="overline"><span /> REXYS STUDIO PRESENTS</div><h1>ODYSSEY<span>RALLY HORIZON</span></h1><p>Find your limit. Leave it behind.</p></div>
        <nav className="menu-navigation" aria-label="Game modes">
          <button className="menu-item primary-menu-item" onClick={onOdyssey} disabled={!save.campaign.started}><Route size={21}/><span><strong>CONTINUE</strong><small>{save.campaign.started?"Your journey. The next horizon.":"Begin your Odyssey below."}</small></span><ArrowRight className="menu-arrow" size={23}/></button><button className="menu-item" onClick={onNew}><Flag size={19}/><strong>NEW GAME / ODYSSEY</strong><ChevronRight className="menu-arrow" size={17}/></button>
          <button className="menu-item" onClick={onCampaign}><Trophy size={19}/><strong>STAGES</strong><ChevronRight className="menu-arrow" size={17}/></button>
          <button className="menu-item" onClick={onFreeRoam}><Mountain size={19}/><strong>FREE ROAM</strong><ChevronRight className="menu-arrow" size={17}/></button>
          <button className="menu-item" onClick={() => onPanel('cars')}><CarFront size={20} /><strong>VEHICLES</strong><ChevronRight className="menu-arrow" size={17} /></button>
          <button className="menu-item" onClick={() => onPanel('settings')}><SlidersHorizontal size={19} /><strong>SETTINGS</strong><ChevronRight className="menu-arrow" size={17} /></button>
        </nav><div className="menu-secondary"><button onClick={onMultiplayer}>MULTIPLAYER</button><button onClick={()=>onPanel("career")}>QUICK RALLY</button><button onClick={()=>onPanel("garage")}>GARAGE</button><button onClick={()=>onPanel("credits")}>CREDITS</button></div>
        <div className="local-status"><span className="status-dot" /><span>ALL ROADS. NO LIMITS.</span><span className="local-status-line" /><span>LOCAL SAVES</span></div>
      </section>

      <aside className="scene-caption"><span className="caption-rule" /><div><span>YOUR RALLY MACHINE</span><p>{selectedVehicle.name}</p></div></aside>
      <section className="briefing-cards" aria-label="Rally briefing">
        <button className="briefing-card stage-card" onClick={onStart}><div className="stage-thumbnail"><Mountain size={28} /></div><div className="briefing-content"><span className="card-eyebrow">YOUR NEXT STAGE</span><h2>{stage.name} <ArrowUpRight size={17} /></h2><p>{stage.region} · Chapter {stage.chapter+1}</p><div className="stage-tags"><span><Route size={11} /> {(stage.length/1000).toFixed(1)} KM</span><span>{stage.surface.toUpperCase()}</span><span><Sun size={12} /> {stage.timeOfDay?.toUpperCase()}</span></div></div></button>
        <button className="briefing-card vehicle-card" onClick={() => onPanel('cars')}><div className="briefing-content"><span className="card-eyebrow">READY TO DRIVE</span><h2>{selectedVehicle.name} <ChevronRight size={17} /></h2><p>{selectedVehicle.description}</p><div className="car-stats"><span><strong>{selectedVehicle.power} <small>HP</small></strong>POWER</span><span><strong>{selectedVehicle.body.toUpperCase()}</strong>CLASS</span><span><strong>{selectedVehicle.mass} <small>KG</small></strong>WEIGHT</span></div></div><span className="vehicle-icon"><CarFront strokeWidth={1} size={52} /></span></button>
      </section>
      <footer className="game-footer"><div className="footer-controls"><button onClick={onStart}><kbd>↵</kbd> SELECT</button><button onClick={() => onPanel('controls')}><Keyboard size={15} /> CONTROLS</button></div><div className="footer-build"><span className="status-dot" /> RALLY ADVENTURE <span>LOCAL SAVE</span></div><div className="footer-right">{save.bestTime && <span className="best-time">BEST {formatTime(save.bestTime)}</span>}<button onClick={onMute} aria-label={muted ? 'Enable sound' : 'Mute sound'} title={muted ? 'Enable sound' : 'Mute sound'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button><button onClick={() => onPanel('controls')} aria-label="Help and controls"><CircleHelp size={16} /></button><span className="webgl-label"><Gauge size={12} /> WEBGL</span></div></footer>
    </main>
  )
}
