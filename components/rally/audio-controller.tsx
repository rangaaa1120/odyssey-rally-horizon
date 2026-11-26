'use client'

import {useEffect,useRef,useState} from 'react'
import {audioSystem} from '@/lib/rally/audio-system'
import type {RallySettings} from '@/lib/rally/save'

type Scene=Parameters<typeof audioSystem.setScene>[0]
type Status=typeof audioSystem.status

// One controller for the mounted game, including early-return story / LAN screens.
// No animation loop or racing telemetry is subscribed to React state here.
export function useAudioController(settings:RallySettings,ready:boolean,scene:Scene,boundary:string){
  const [status,setStatus]=useState<Status>(()=>audioSystem.status)
  const previousScene=useRef<Scene|null>(null)
  useEffect(()=>{
    const updateStatus=()=>setStatus(audioSystem.status)
    const unsubscribe=audioSystem.subscribeStatus(updateStatus)
    updateStatus()
    const unlock=(event:PointerEvent|KeyboardEvent)=>{
      if(!event.isTrusted)return
      if(event instanceof KeyboardEvent&&(event.repeat||event.ctrlKey||event.metaKey||event.altKey))return
      if(event instanceof PointerEvent&&event.button!==0)return
      if(audioSystem.status==='running')return
      // Initiate synchronously inside the actual event; no delayed autoplay attempt.
      void audioSystem.unlock().catch(updateStatus)
    }
    const visible=()=>audioSystem.setVisible(document.visibilityState==='visible')
    const control=(target:EventTarget|null)=>{
      if(!(target instanceof Element))return null
      const element=target.closest<HTMLElement>('button,[role="button"],a[href]')
      if(!element||element.matches(':disabled,[aria-disabled="true"]')||element.closest('.touch-controls,.race-header,[inert]'))return null
      return element
    }
    let lastHover=0,lastSelection=0
    const hover=(event:PointerEvent)=>{
      if(!event.isTrusted||event.pointerType==='touch')return
      const element=control(event.target)
      if(!element||(event.relatedTarget instanceof Node&&element.contains(event.relatedTarget)))return
      const now=performance.now();if(now-lastHover<100)return
      lastHover=now;audioSystem.cue('hover')
    }
    const activate=(event:MouseEvent)=>{
      if(!event.isTrusted)return
      const element=control(event.target);if(!element)return
      const now=performance.now();if(now-lastSelection<75)return
      lastSelection=now
      audioSystem.cue(element.matches('[aria-selected],[aria-pressed],.stage-select')?'select':'confirm')
    }
    const selection=(event:Event)=>{
      if(!event.isTrusted||!(event.target instanceof HTMLSelectElement)||event.target.matches(':disabled'))return
      const now=performance.now();if(now-lastSelection<75)return
      lastSelection=now;audioSystem.cue('select')
    }
    window.addEventListener('pointerdown',unlock,true)
    window.addEventListener('keydown',unlock,true)
    document.addEventListener('visibilitychange',visible)
    document.addEventListener('pointerover',hover)
    document.addEventListener('click',activate,true)
    document.addEventListener('change',selection,true)
    visible()
    return()=>{
      unsubscribe()
      window.removeEventListener('pointerdown',unlock,true)
      window.removeEventListener('keydown',unlock,true)
      document.removeEventListener('visibilitychange',visible)
      document.removeEventListener('pointerover',hover)
      document.removeEventListener('click',activate,true)
      document.removeEventListener('change',selection,true)
      audioSystem.setScene('off')
      audioSystem.setVisible(false)
    }
  },[])
  useEffect(()=>{if(ready)audioSystem.configure(settings)},[ready,settings])
  useEffect(()=>{
    if(!ready)return
    audioSystem.setScene(scene)
    if(scene!=='race')audioSystem.setPaused(false)
    if(previousScene.current!==null&&previousScene.current!==scene&&scene!=='race'&&scene!=='off')audioSystem.cue(scene==='ending'?'ending':'transition')
    previousScene.current=scene
  },[ready,scene,boundary])
  return status
}

export function AudioFeedback({status,hidden}:{status:Status;hidden:boolean}){
  if(hidden||status==='running')return null
  return <p className="audio-feedback" role="status" aria-live="polite" style={{position:'fixed',left:'50%',bottom:'max(10px, env(safe-area-inset-bottom))',transform:'translateX(-50%)',zIndex:1000,margin:0,padding:'7px 12px',maxWidth:'90vw',width:'max-content',border:'1px solid #b7c1a85c',borderRadius:4,background:'#142124eb',color:'#e4dfc5',fontSize:11,lineHeight:1.5,textAlign:'center',pointerEvents:'none'}}>{status==='unavailable'?'Audio is unavailable in this browser.':status==='suspended'?'Tap or press a key to resume audio.':'Tap or press a key to enable audio.'}</p>
}
