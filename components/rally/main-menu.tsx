'use client'

import { ArrowUpRight, Flag, Mountain, Trophy, CarFront, SlidersHorizontal, Volume2, VolumeX, Keyboard, Radio } from 'lucide-react'
import { RouteArt } from './route-art'
import dynamic from 'next/dynamic'
const MenuScene=dynamic(()=>import('./menu-scene').then(m=>m.MenuScene),{ssr:false})
import {cleanAppearance} from '@/lib/rally/vehicle-options'
import { type SaveData } from '@/lib/rally/save'
import type { Vehicle } from '@/lib/rally/vehicles'
import { getStage, withEnvironment } from '@/lib/rally/stages'

export type Panel = 'cars' | 'career' | 'garage' | 'settings' | 'credits' | 'controls' | null
export function MainMenu({ onFreeRoam, onMultiplayer, paused, onNew, onStart, onOdyssey, onCampaign, onPanel, save, muted, onMute, selectedVehicle }: { onFreeRoam:()=>void; onMultiplayer:()=>void; paused:boolean; onNew:()=>void; onStart: () => void; onOdyssey:()=>void; onCampaign:()=>void; onPanel: (panel: Panel) => void; save: SaveData; muted: boolean; onMute: () => void; selectedVehicle: Vehicle }) {
  const stage = withEnvironment(getStage(save.activeStageId), save.settings)
  return (
    <main className="main-menu service-menu">
      <section className="service-nav">
        <header className="studio-sign"><span className="speed-mark" aria-hidden="true"><i/><i/><i/></span> REXYS STUDIO</header>
        <h1 className="service-title">ODYSSEY<span>Rally Horizon</span></h1>
        <nav className="service-links" aria-label="Game modes">
          <button className="story-entry" onClick={save.campaign.started?onOdyssey:onNew}><Flag/><strong>{save.campaign.started?'CONTINUE':'NEW GAME / ODYSSEY'}</strong><ArrowUpRight/></button>
          {save.campaign.started&&<button onClick={onNew}>New game / Odyssey</button>}
          <button onClick={onCampaign}><Trophy/>STAGES</button>
          <button onClick={onFreeRoam}><Mountain/>FREE ROAM</button>
          <button onClick={()=>onPanel('garage')}><CarFront/>GARAGE</button>
          <button onClick={onMultiplayer}><Radio/>MULTIPLAYER</button>
          <button onClick={()=>onPanel('settings')}><SlidersHorizontal/>SETTINGS</button>
          <button onClick={()=>onPanel('career')}><Flag/>QUICK RALLY</button>
        </nav>
        <div className="service-footer"><button onClick={()=>onPanel('controls')} aria-label="Driving controls"><Keyboard/></button><button onClick={onMute} aria-label={muted?'Enable sound':'Mute sound'}>{muted?<VolumeX/>:<Volume2/>}</button><button onClick={()=>onPanel('credits')}>CREDITS</button></div>
      </section>
      <section className="service-paddock" aria-label="Rally briefing">
        <header className="paddock-header"><span>Campaign <b>{save.campaign.completed.length} / 12</b></span><span>{save.credits.toLocaleString()} CR</span></header>
        <div className="paddock-scene"><MenuScene vehicle={selectedVehicle} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} color={save.settings.color} high={['high','ultra'].includes(save.settings.quality)} reducedMotion={!!save.settings.reducedMotion} paused={paused}/></div>
        <div className="paddock-brief"><button className="paddock-car" onClick={()=>onPanel('cars')}><small>Selected vehicle</small><strong>{selectedVehicle.name}</strong><span>{selectedVehicle.drive} · {selectedVehicle.power} hp</span></button>
        <button className="stage-card paddock-stage" onClick={onStart}><RouteArt stage={stage}/><span><small>Drive next stage</small><strong>{stage.name}</strong><span>{(stage.length/1000).toFixed(1)} km · {stage.surface}</span></span><ArrowUpRight/></button></div>
      </section>
    </main>
  )
}
