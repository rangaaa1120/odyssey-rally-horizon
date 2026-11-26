'use client'
import {useEffect,useRef,useState} from 'react'
import type {RallyEngine} from '@/lib/rally/engine'
import {LOOK_DEFAULTS,type LookSettings,type PhotoSettings} from '@/lib/rally/orbit-camera'

export function LookOptions({value,onChange}:{value?:LookSettings;onChange:(v:LookSettings)=>void}){
  const v=value??LOOK_DEFAULTS
  return <details className="look-options"><summary>FREE-LOOK OPTIONS</summary>{(['sensitivity','horizontal','vertical'] as const).map(key=><label key={key}>{key.toUpperCase()} <input aria-label={`Look ${key}`} type="range" min="0.25" max="2" step="0.05" value={v[key]} onChange={e=>onChange({...v,[key]:Number(e.target.value)})}/><span>{v[key].toFixed(2)}×</span></label>)}<label><input type="checkbox" checked={v.invertY} onChange={e=>onChange({...v,invertY:e.target.checked})}/> Invert vertical look</label></details>
}

export function PhotoMode({engine,onClose}:{engine:RallyEngine;onClose:()=>void}){
  const [settings,setSettings]=useState(engine.photoSettings)
  const [hidden,setHidden]=useState(false),[guides,setGuides]=useState(false)
  const [preview,setPreview]=useState<string|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const photo=useRef<Blob|null>(null),url=useRef<string|null>(null),mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;if(url.current)URL.revokeObjectURL(url.current)}},[])
  const change=(key:keyof PhotoSettings,value:number)=>{engine.configurePhoto({[key]:value});setSettings(engine.photoSettings)}
  const capture=async()=>{
    setBusy(true);setMessage('')
    try{const blob=await engine.capturePhoto();if(!mounted.current)return;if(url.current)URL.revokeObjectURL(url.current);photo.current=blob;url.current=URL.createObjectURL(blob);setPreview(url.current)}catch(error){if(mounted.current)setMessage(error instanceof Error?error.message:'Capture failed. Try again.')}
    finally{if(mounted.current)setBusy(false)}
  }
  const save=async(share=false)=>{
    if(!photo.current||!preview)return
    const name=`ODYSSEY-${new Date().toISOString().replace(/[:.]/g,'-')}.png`,file=new File([photo.current],name,{type:'image/png'})
    try{
      if(share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'ODYSSEY rally photo'});setMessage('Photo shared.');return}
      const link=document.createElement('a');link.href=preview;link.download=name;document.body.appendChild(link);link.click();link.remove()
      setMessage('Download requested. If this mobile app blocks downloads, press and hold the captured image to save/share it, or take a device screenshot of the preview.')
    }catch(error){setMessage(error instanceof Error&&error.name==='AbortError'?'Share cancelled. Your photo is still here.':'Export is not supported here. Press and hold the image, or take a device screenshot of the preview.')}
  }
  const rows:[keyof PhotoSettings,string,number,number,number][]=[['distance','DISTANCE',4.2,35,.1],['height','HEIGHT',.3,8,.1],['pan','PAN',-8,8,.1],['fov','FIELD OF VIEW',30,90,1],['exposure','EXPOSURE',.4,2,.05]]
  return <section className="photo-mode" aria-label="Photo Mode">
    {guides&&!preview&&<div className="photo-guides" aria-hidden="true"/>}
    <header className="photo-top"><span>PHOTO MODE <small>LOCAL RACE PAUSED</small></span><button onClick={()=>setHidden(!hidden)}>{hidden?'SHOW CONTROLS':'HIDE CONTROLS'}</button><button onClick={onClose}>EXIT · P / ESC</button></header>
    {!hidden&&!preview&&<aside className="photo-tools"><p>Drag / move over the scene to orbit. Scroll to zoom. Touch controls below frame the shot.</p>{rows.map(([key,label,min,max,step])=><label key={key}>{label}<span>{settings[key].toFixed(key==='fov'?0:1)}</span><input aria-label={`Photo ${label.toLowerCase()}`} type="range" min={min} max={max} step={step} value={settings[key]} onChange={e=>change(key,Number(e.target.value))}/></label>)}<label className="photo-check"><input type="checkbox" checked={guides} onChange={e=>setGuides(e.target.checked)}/> Framing guides</label><button onClick={()=>{engine.resetLook();engine.configurePhoto({exposure:1.15});setSettings(engine.photoSettings)}}>RESET CAMERA</button><button className="solid-button" disabled={busy} onClick={capture}>{busy?'CAPTURING…':'TAKE PHOTO'}</button></aside>}
    {preview&&<div className="photo-preview"><img src={preview} alt="Captured ODYSSEY rally photograph"/><div><button onClick={()=>{setPreview(null);setMessage('')}}>ANOTHER PHOTO</button><button className="solid-button" onClick={()=>save()}>DOWNLOAD PNG</button><button onClick={()=>save(true)}>SHARE / SAVE</button><button onClick={onClose}>RETURN TO RALLY</button></div></div>}
    {message&&<p className="photo-message" role="status">{message}</p>}
  </section>
}
