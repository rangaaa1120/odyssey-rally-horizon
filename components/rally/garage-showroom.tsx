'use client'

import {useState} from 'react'
import dynamic from 'next/dynamic'
import {VEHICLES,getVehicle,tunedVehicle,vehicleUnlocked,unlockDescription,UPGRADE_KEYS,cleanUpgrades,upgradeCost,type Upgrade} from '@/lib/rally/vehicles'
import {cleanAppearance,cleanSetup,recommendSetup,type Appearance,type RallySetup} from '@/lib/rally/vehicle-options'
import {getStage,withEnvironment} from '@/lib/rally/stages'
import type {SaveData} from '@/lib/rally/save'
const VehiclePreview=dynamic(()=>import('./vehicle-preview').then(m=>m.VehiclePreview),{ssr:false})

const upgrades:Record<Upgrade,{name:string;description:string}>={
 engine:{name:'ENGINE',description:'More power and acceleration demand. Extra torque can exceed available tire traction.'},
 transmission:{name:'TRANSMISSION',description:'Shorter shifts reduce time off power. Gear count and automatic rev matching are preserved.'},
 suspension:{name:'SUSPENSION',description:'More travel and rough-ground traction; softer body response on smooth roads.'},
 grip:{name:'TIRES',description:'More tire traction and lateral grip. A grippier car resists rally slides.'},
 brakes:{name:'BRAKES',description:'Stronger deceleration. Hard braking also loads the existing cornering response.'},
 weight:{name:'WEIGHT',description:'Lower mass improves acceleration and braking, with a more responsive, less settled turn-in.'},
}
const setupFields:{key:keyof RallySetup;title:string;choices:[string,string][];help:string}[]=[
 {key:'tires',title:'TIRE COMPOUND',choices:[['balanced','Balanced'],['grip','Grip / tarmac'],['loose','Loose surface']],help:'Grip favors tarmac. Loose tires improve dirt/mud traction, trading a little paved-road grip and top speed.'},
 {key:'suspension',title:'SUSPENSION',choices:[['soft','Soft'],['balanced','Balanced'],['stiff','Stiff']],help:'Soft travel cushions rough ground; stiff suspension sharpens response with less landing absorption.'},
 {key:'brakeBias',title:'BRAKE BIAS',choices:[['front','Front / stable'],['balanced','Balanced'],['rear','Rear / rotation']],help:'Adjusts brake-induced cornering rotation in the existing controller, not a separate per-wheel brake simulation.'},
 {key:'gearing',title:'GEARING',choices:[['acceleration','Acceleration'],['balanced','Balanced'],['speed','Top speed']],help:'Short gearing raises acceleration and RPM at a given speed; long gearing trades acceleration for speed.'},
 {key:'rideHeight',title:'RIDE HEIGHT',choices:[['low','Low'],['balanced','Balanced'],['high','High']],help:'High raises the body and improves rough-ground capability, with more roll and slower turn-in. Low reverses the tradeoff.'},
]
export function GarageShowroom({save,onSelect,onPurchase,onStart,onStages,onStoryStages,onUpgrade,onCustomize,onSetup}:{save:SaveData;onSelect:(id:string)=>void;onPurchase:(id:string)=>void;onStart:()=>void;onStages:()=>void;onStoryStages:()=>void;onUpgrade:(id:string,u:Upgrade)=>void;onCustomize:(id:string,a:Appearance)=>void;onSetup:(id:string,s:RallySetup)=>void}){
 const [inspected,setInspected]=useState(save.selectedVehicleId),[tab,setTab]=useState<'overview'|'customize'|'upgrades'|'setup'>('overview'),[ownedOnly,setOwnedOnly]=useState(false)
 const base=getVehicle(inspected),levels=cleanUpgrades(save.upgrades[base.id]),setup=cleanSetup(save.setups[base.id]),appearance=cleanAppearance(save.appearances[base.id],save.settings.color)
 const v=tunedVehicle(base.id,levels,setup),unlocked=vehicleUnlocked(base,save),selected=save.selectedVehicleId===base.id
 const nativeStage=getStage(save.activeStageId),stage=withEnvironment(nativeStage,nativeStage.campaign?{weather:'stage',timeOfDay:'stage'}:save.settings),recommendation=recommendSetup(stage)
 const traction=1.1*(v.tireTraction??1)*(v.tireCompound==='grip'?1.08:v.tireCompound==='loose'?.95:1)
 const launch=Math.min(v.acceleration*.7,(v.tractionLimit??v.acceleration)*.65*traction*(v.drive==='FWD'?.93:v.drive==='RWD'?.96:1))-.28
 const stats=[
  ['POWER',v.power+' HP',v.power/550],['TOP SPEED',Math.round(v.topSpeed*3.6)+' KM/H',v.topSpeed/90],
  ['ACCELERATION',launch.toFixed(1)+' m/s²',launch/20],['GRIP',v.grip.toFixed(2),v.grip/12],
  ['BRAKING',(v.brake*(.35+.65*traction/1.1)).toFixed(1)+' m/s²',v.brake/50],['WEIGHT',v.mass+' KG',v.mass/2200],
  ['TURN RESPONSE',((2.5/v.wheelbase)*(v.steerResponse??1)).toFixed(2)+' ×',(2.5/v.wheelbase)*(v.steerResponse??1)/1.5],['OFF-ROAD',Math.round(v.offroad*100)+'%',v.offroad],
 ] as const
 const change=<K extends keyof Appearance>(key:K,value:Appearance[K])=>onCustomize(base.id,{...appearance,[key]:value})
 return <section className="garage-showroom">
  <div className="garage-topline"><span>YOUR WORKSHOP / {save.credits} CR</span><label><input type="checkbox" checked={ownedOnly} onChange={e=>{setOwnedOnly(e.target.checked);if(e.target.checked&&!unlocked)setInspected(save.selectedVehicleId)}}/> OWNED ONLY</label></div>
  <div className="roster-strip" aria-label="Vehicle roster">{VEHICLES.filter(car=>!ownedOnly||vehicleUnlocked(car,save)).map(car=><button key={car.id} aria-pressed={inspected===car.id} onClick={()=>setInspected(car.id)}><strong>{car.name}</strong><small>{car.drive} · {car.body.toUpperCase()} · {save.selectedVehicleId===car.id?'SELECTED':vehicleUnlocked(car,save)?'OWNED':'LOCKED'}</small></button>)}</div>
  <div className="showroom-layout">
   <VehiclePreview key={v.id} id={v.id} color={save.settings.color} appearance={appearance} vehicle={v} reducedMotion={save.settings.reducedMotion} showroom volume={save.settings.muted?0:save.settings.volume}/>
   <div className="vehicle-information">
    <span className="card-eyebrow">{v.class} / {v.drive}</span><h3>{v.name}</h3>
    <p className="garage-ownership" role="status">{unlocked?(selected?'ACTIVE VEHICLE':'OWNED · PREVIEWING'):'LOCKED · '+unlockDescription(base)}</p>
    {unlocked?<button className="solid-button" disabled={selected} onClick={()=>onSelect(v.id)}>{selected?'SELECTED FOR RALLY':'SELECT VEHICLE'}</button>:<button className="solid-button" disabled={save.credits<base.price} onClick={()=>onPurchase(v.id)}>UNLOCK · {base.price} CR</button>}
    <div className="garage-tabs" role="tablist" aria-label="Vehicle workshop">{(['overview','customize','upgrades','setup'] as const).map(t=><button key={t} role="tab" aria-selected={tab===t} aria-controls="garage-tab-panel" id={'garage-tab-'+t} onClick={()=>setTab(t)}>{t==='setup'?'RALLY SETUP':t.toUpperCase()}</button>)}</div>
    <div id="garage-tab-panel" role="tabpanel" aria-labelledby={'garage-tab-'+tab}>
    {tab==='overview'&&<><p>{v.description}</p><div className="vehicle-stat-bars">{stats.map(([name,value,ratio])=><div key={name}><span>{name}<strong>{value}</strong></span><div className="stat-track"><i style={{width:Math.min(100,ratio*100)+'%'}}/></div></div>)}</div><p className="vehicle-spec-note">{v.torque} Nm · {v.gears} gears · {v.redline} RPM<br/>SHIFT {Math.round((v.shiftDuration??.22)*1000)} ms · TRAVEL {v.suspension.toFixed(2)}<br/>{UPGRADE_KEYS.map(k=>upgrades[k].name+' '+(levels[k]??0)+'/5').join(' · ')}</p><small className="vehicle-spec-note">Calculated tune values, not measured 0–100 times. Acceleration/braking assume dry tarmac; surface, speed and traction affect the run. Turn response includes the existing wheelbase-dependent steering rate.</small></>}
    {tab==='customize'&&<fieldset className="garage-editor" disabled={!unlocked}><legend>BODY & RALLY FINISH</legend><div className="paint-grid">{([['paint','PRIMARY PAINT'],['secondary','ROOF / STRIPES'],['wheelColor','WHEEL COLOR']] as const).map(([key,label])=><label key={key}>{label}<input type="color" aria-label={label} value={appearance[key]} onInput={e=>change(key,e.currentTarget.value)} onChange={e=>change(key,e.target.value)}/></label>)}</div><label>WHEEL STYLE<select value={appearance.wheelStyle} onChange={e=>change('wheelStyle',e.target.value as Appearance['wheelStyle'])}><option value="rally">Rally alloy</option><option value="multi">Multi-spoke</option><option value="disc">Aero disc</option></select></label><label>LIVERY<select value={appearance.livery} onChange={e=>onCustomize(base.id,{...appearance,livery:e.target.value as Appearance['livery'],secondary:e.target.value!=='none'&&appearance.secondary===appearance.paint?(appearance.paint==='#e4dfd1'?'#26343a':'#e4dfd1'):appearance.secondary})}><option value="none">Clean body</option><option value="twin">Twin rally stripes</option><option value="side">Side stripe</option></select></label><label>RALLY NUMBER<input type="number" min={1} max={99} placeholder="None" value={appearance.number??''} onChange={e=>change('number',e.target.value===''?null:Number(e.target.value))}/></label><p className="vehicle-spec-note">{unlocked?'Saved immediately for this vehicle. Finishes carry into the menu and rally.':'Unlock this vehicle to customize it.'} Body proportions and wheel positions never change.</p></fieldset>}
    {tab==='upgrades'&&<div className="workshop-upgrades">{UPGRADE_KEYS.map(k=>{const level=levels[k]??0,cost=upgradeCost(level),next=tunedVehicle(base.id,{...levels,[k]:Math.min(5,level+1)},setup),value=k==='engine'?Math.round(v.power)+' → '+Math.round(next.power)+' HP':k==='transmission'?Math.round((v.shiftDuration??.22)*1000)+' → '+Math.round((next.shiftDuration??.22)*1000)+' ms':k==='suspension'?v.suspension.toFixed(2)+' → '+next.suspension.toFixed(2)+' travel':k==='grip'?v.grip.toFixed(2)+' → '+next.grip.toFixed(2)+' grip':k==='brakes'?v.brake.toFixed(1)+' → '+next.brake.toFixed(1)+' brake coefficient':v.mass+' → '+next.mass+' kg';return <div key={k}><div><h4>{upgrades[k].name} <small>{level===0?'STOCK':'LEVEL '+level} / 5</small></h4><p>{upgrades[k].description}</p><strong>{level===5?'FULLY UPGRADED':value}</strong></div><button aria-label={'Upgrade '+upgrades[k].name} disabled={!unlocked||level>=5||save.credits<cost} onClick={()=>onUpgrade(base.id,k)}>{level===5?'MAXED':cost+' CR'}</button></div>})}<p className="vehicle-spec-note">Upgrades apply to the inspected vehicle. Purchased levels are permanent; rally setup remains freely adjustable.</p></div>}
    {tab==='setup'&&<fieldset className="garage-editor" disabled={!unlocked}><legend>PREPARE FOR {stage.name}</legend><div className="setup-recommendation"><p>{recommendation.reason}</p><button className="outline-button" onClick={()=>onSetup(base.id,recommendation.setup)}>APPLY RECOMMENDED SETUP</button></div>{setupFields.map(f=><label key={f.key}>{f.title}<select value={setup[f.key]} onChange={e=>onSetup(base.id,{...setup,[f.key]:e.target.value})}>{f.choices.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><small>{f.help}</small></label>)}<p className="vehicle-spec-note">Setup is saved per vehicle. Changes apply at the next stage launch or resume. Downforce is not simulated, so no aero setting is offered.</p></fieldset>}
    </div>
   </div>
  </div>
  <div className="garage-actions"><button className="solid-button" onClick={onStart}>DRIVE · {getVehicle(save.selectedVehicleId).name}</button><button className="outline-button" onClick={onStages}>QUICK STAGES</button><button className="outline-button" onClick={onStoryStages}>ODYSSEY STAGES</button></div>
 </section>
}
