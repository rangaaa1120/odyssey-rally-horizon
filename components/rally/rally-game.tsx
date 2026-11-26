'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { MainMenu, type Panel } from './main-menu'
import { GamePanel, GameDialog } from './game-panel'
import { defaultSettings, loadSave, writeSave, type RallySettings, type SaveData, type RunSave } from '@/lib/rally/save'
import { getVehicle, tunedVehicle, upgradeCost, vehicleUnlocked, earnedVehicleIds, cleanUpgrades, type Upgrade } from '@/lib/rally/vehicles'
import {cleanAppearance,cleanSetup,type Appearance,type RallySetup} from '@/lib/rally/vehicle-options'
import { STAGES, getStage, type Stage } from '@/lib/rally/stages'
import { CAMPAIGN_STAGES, campaignUnlocked } from '@/lib/rally/campaign-data'
import { Opening, StoryIntro, StageBriefing, CampaignBoard, Ending } from './story-flow'
import {AudioFeedback,useAudioController} from './audio-controller'
import {OPEN_WORLD_STAGE,cleanExploration,WORLD_LOCATIONS,type ExplorationSave} from '@/lib/rally/open-world-data'

const Multiplayer=dynamic(()=>import('./multiplayer').then(m=>m.Multiplayer),{ssr:false})
const RaceView = dynamic(() => import('./race-view').then(module => module.RaceView), { ssr: false, loading: () => <div className="stage-loading" role="status"><span className="speed-mark"><i /><i /><i /></span><h2>FINDING YOUR HORIZON</h2><p>Preparing your stage…</p></div> })

export function RallyGame() {
  const [multiplayer,setMultiplayer]=useState(false)
  const [racing, setRacing] = useState(false)
  const [freeRoam,setFreeRoam]=useState(false)
  const [raceStage,setRaceStage]=useState<string|null>(null)
  const [opening,setOpening]=useState(true)
  const closeOpening=useCallback(()=>setOpening(false),[])
  const [storyMode,setStoryMode]=useState<'intro'|'briefing'|'ending'|null>(null)
  const [briefingId,setBriefingId]=useState('story-leaving')
  const [campaignBoard,setCampaignBoard]=useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [save, setSave] = useState<SaveData>(() => loadSave(false))
  const [ready, setReady] = useState(false)
  const [confirmation,setConfirmation]=useState<{title:string;message:string;accept:()=>void}|null>(null)
  const confirmationPanel=confirmation&&<GameDialog title={confirmation.title} eyebrow="Campaign" onClose={()=>setConfirmation(null)}><p className="dialog-intro">{confirmation.message}</p><div className="pause-actions"><button className="outline-button" onClick={()=>setConfirmation(null)}>Cancel</button><button className="solid-button" onClick={()=>{setConfirmation(null);confirmation.accept()}}>Continue</button></div></GameDialog>
  const muted = !!save.settings.muted
  useEffect(() => { setSave(loadSave()); setReady(true) }, [])
  const [saveError, setSaveError] = useState(false)
  const audioScene=!ready?'off':opening?'opening':storyMode==='ending'?'ending':racing||freeRoam?'race':panel==='credits'?'credits':panel==='garage'||panel==='cars'||(storyMode==='intro'&&save.campaign.introStep>=3)?'garage':'menu'
  const audioStatus=useAudioController(save.settings,ready,audioScene,multiplayer?'multiplayer':racing?'racing':storyMode??panel??'menu')
  const audioFeedback=<AudioFeedback status={audioStatus} hidden={!ready||muted||save.settings.volume<=0}/>

  const commit = useCallback((next: SaveData) => { setSave(next); setSaveError(!writeSave(next)) }, [])

  const prepareStage=(stage:Stage)=>{if(!campaignUnlocked(stage,save.campaign.completed))return;setCampaignBoard(false);setBriefingId(stage.id);setStoryMode('briefing')}
  const enterCampaign=()=>{
    if(!save.campaign.started){commit({...save,campaign:{...save.campaign,started:true}});setStoryMode('intro');return}
    if(save.campaign.introStep<5){setStoryMode('intro');return}
    if(save.campaign.completed.length===12&&!save.campaign.endingSeen){setStoryMode('ending');return}
    const stage=getStage(save.campaign.currentStageId)
    if(save.activeRun?.stageId===stage.id){setRaceStage(stage.id);setRacing(true)}else prepareStage(stage)
  }
  const startSelected=()=>{if(getStage(save.activeStageId).campaign){enterCampaign();return}setRaceStage(save.activeStageId);setRacing(true)}
  const advanceStory=()=>{const step=Math.min(5,save.campaign.introStep+1);commit({...save,campaign:{...save.campaign,started:true,introStep:step}});if(step===5)prepareStage(CAMPAIGN_STAGES[0])}
  const driveBriefing=()=>{const stage=getStage(briefingId);if(!campaignUnlocked(stage,save.campaign.completed))return;commit({...save,activeStageId:stage.id,activeRun:save.activeRun?.stageId===stage.id?save.activeRun:null,campaign:{...save.campaign,started:true,introStep:5,currentStageId:stage.id}});setRaceStage(stage.id);setStoryMode(null);setRacing(true)}
  const nextStoryStage=()=>{const current=getStage(raceStage!);setRacing(false);setRaceStage(null);if(current.campaign?.order===11)setStoryMode('ending');else prepareStage(CAMPAIGN_STAGES[(current.campaign?.order??0)+1])}
  const updateSettings = (settings: RallySettings) => {
    const next = { ...save, settings }
    setSave(next)
    setSaveError(!writeSave(next))
  }

  const selectVehicle = useCallback((vehicleId: string) => {
    setSave(previous => {
      if(getVehicle(vehicleId).id!==vehicleId||!vehicleUnlocked(getVehicle(vehicleId),previous))return previous
      const unlockedVehicles = previous.unlockedVehicles.includes(vehicleId)
        ? previous.unlockedVehicles
        : [...previous.unlockedVehicles, vehicleId]

      const next = { ...previous, selectedVehicleId: vehicleId, unlockedVehicles }
      setSaveError(!writeSave(next))
      return next
    })
  }, [])

  const selectStage = useCallback((stageId: string) => {
    commit({ ...save, activeStageId: stageId, activeRun: null })
  }, [commit, save])

  const purchaseVehicle = useCallback((vehicleId: string) => {
    const vehicle = getVehicle(vehicleId)
    if (vehicle.id!==vehicleId || vehicleUnlocked(vehicle,save) || save.credits < vehicle.price) return
    commit({ ...save, credits: save.credits - vehicle.price, unlockedVehicles: [...save.unlockedVehicles, vehicleId] })
  }, [commit, save])

  const upgradeVehicle = useCallback((id:string, upgrade: Upgrade) => {
    setSave(previous=>{
      if(!vehicleUnlocked(getVehicle(id),previous))return previous
      const current=cleanUpgrades(previous.upgrades[id]),level=current[upgrade]??0,cost=upgradeCost(level)
      if(level>=5||previous.credits<cost)return previous
      const next={...previous,credits:previous.credits-cost,upgrades:{...previous.upgrades,[id]:{...current,[upgrade]:level+1}}}
      setSaveError(!writeSave(next));return next
    })
  }, [])
  const customizeVehicle=useCallback((id:string,appearance:Appearance)=>{
    setSave(previous=>{if(!vehicleUnlocked(getVehicle(id),previous))return previous;const next={...previous,appearances:{...previous.appearances,[id]:cleanAppearance(appearance,previous.settings.color)}};setSaveError(!writeSave(next));return next})
  },[])
  const setupVehicle=useCallback((id:string,setup:RallySetup)=>{
    setSave(previous=>{if(!vehicleUnlocked(getVehicle(id),previous))return previous;const next={...previous,setups:{...previous.setups,[id]:cleanSetup(setup)}};setSaveError(!writeSave(next));return next})
  },[])

  const autosave = useCallback((snapshot: RunSave) => {
    setSave(previous => {
      const next = { ...previous, activeStageId: snapshot.stageId, activeRun: snapshot }
      setSaveError(!writeSave(next))
      return next
    })
  }, [])

  const saveExploration=useCallback((snapshot:ExplorationSave)=>setSave(previous=>{
    const old=cleanExploration(previous.exploration),world=cleanExploration(snapshot)
    const rewards=world.completed.filter(id=>['six-regions','family-memories','all-viewpoints'].includes(id)&&!old.completed.includes(id)).length*250
    const next={...previous,exploration:world,credits:previous.credits+rewards};setSaveError(!writeSave(next));return next
  }),[])
  const returnWorld=()=>{setRacing(false);setFreeRoam(true);setSave(previous=>{const next={...previous,exploration:{...cleanExploration(previous.exploration),returnStage:null}};setSaveError(!writeSave(next));return next})}
  const enterWorldEvent=(id:string,world:ExplorationSave)=>{
    const stage=getStage(id)
    if(!WORLD_LOCATIONS.some(l=>l.stageId===id)||!campaignUnlocked(stage,save.campaign.completed))return
    const enter=()=>{commit({...save,exploration:{...cleanExploration(world),returnStage:id},activeStageId:id,activeRun:save.activeRun?.stageId===id?save.activeRun:null})
    setFreeRoam(false);setRaceStage(id);setRacing(true)}
    if(save.activeRun&&save.activeRun.stageId!==id)setConfirmation({title:'Replace unfinished rally?',message:'Your current timed run will be replaced. Exploration and completed stages are saved.',accept:enter});else enter()
  }

  const finish = useCallback((time: number, stageId: string, splits:number[]) => {
    setSave(previous => {
      const stage = getStage(stageId), firstCompletion = !previous.completedStages.includes(stage.id)
      const nextStage = stage.campaign?CAMPAIGN_STAGES[stage.campaign.order+1]:STAGES[STAGES.findIndex(item => item.id === stage.id) + 1]
      const campaignCompleted=stage.campaign?Array.from(new Set([...previous.campaign.completed,stage.id])):previous.campaign.completed
      const campaign=stage.campaign?{...previous.campaign,started:true,introStep:5,completed:campaignCompleted,currentStageId:nextStage?.id??stage.id}:previous.campaign
      const completedStages = firstCompletion ? [...previous.completedStages, stage.id] : previous.completedStages
      const world=previous.exploration,location=world?.returnStage===stageId?WORLD_LOCATIONS.find(l=>l.stageId===stageId):undefined
      const next = { ...previous, exploration:location&&world?{...world,completed:Array.from(new Set([...world.completed,location.id]))}:world, campaign, unlockedVehicles:earnedVehicleIds({...previous,campaign}), bestTime: previous.bestTime ? Math.min(previous.bestTime, time) : time, runs: previous.runs + 1, credits: previous.credits + (firstCompletion ? stage.reward : Math.round(stage.reward * .2)), completedStages, stageRecords: { ...previous.stageRecords, [stage.id]: { bestTime: previous.stageRecords[stage.id] ? Math.min(previous.stageRecords[stage.id].bestTime, time) : time, completed: true, bestSplits:!previous.stageRecords[stage.id]||time<previous.stageRecords[stage.id].bestTime?splits:previous.stageRecords[stage.id].bestSplits } }, activeRun: null, activeStageId: nextStage?.id ?? stage.id }
      setSaveError(!writeSave(next))
      return next
    })
  }, [])

  // Mutation handlers already persist once, including autosave and finish.
  // Avoid repeating synchronous storage serialization after every save state render.

  if (!ready) return <div className="stage-loading" role="status"><h2>ODYSSEY</h2><p>Getting your rally ready…</p></div>
  if(multiplayer)return <><Multiplayer save={save} onBack={()=>setMultiplayer(false)}/>{audioFeedback}</>
  if(opening)return <><Opening onDone={closeOpening}/>{audioFeedback}</>
  if(storyMode==='intro')return <><StoryIntro step={save.campaign.introStep} reducedMotion={save.settings.reducedMotion} onNext={advanceStory} onSkip={()=>commit({...save,campaign:{...save.campaign,started:true,introStep:4}})} onBack={()=>setStoryMode(null)}/>{audioFeedback}</>
  if(storyMode==='briefing')return <><StageBriefing stage={getStage(briefingId)} onDrive={driveBriefing} onBack={()=>setStoryMode(null)}/>{audioFeedback}</>
  if(storyMode==='ending')return <><Ending onDone={()=>{commit({...save,campaign:{...save.campaign,endingSeen:true}});setStoryMode(null)}}/>{audioFeedback}</>
  const displayedStage=getStage(raceStage??save.activeStageId)
  if(freeRoam)return <><RaceView key="free-roam" externalPause={!!confirmation} settings={save.settings} stage={OPEN_WORLD_STAGE} bestTime={null} vehicle={tunedVehicle(save.selectedVehicleId,save.upgrades[save.selectedVehicleId],save.setups[save.selectedVehicleId])} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} exploration={cleanExploration(save.exploration)} onExplorationSave={saveExploration} onWorldEvent={enterWorldEvent} campaignCompleted={save.campaign.completed} onSettings={updateSettings} onAutosave={()=>{}} onComplete={()=>{}} onGarage={()=>{setFreeRoam(false);setPanel('garage')}} onQuit={()=>setFreeRoam(false)}/>{confirmationPanel}{saveError&&<p className="save-warning" role="status">Storage unavailable: exploration is kept only for this session.</p>}{audioFeedback}</>
  return (
    <>
      {racing ? <RaceView onSettings={next=>updateSettings({...save.settings,musicVolume:next.musicVolume,look:next.look})} appearance={cleanAppearance(save.appearances[save.selectedVehicleId],save.settings.color)} onGarage={()=>{setRacing(false);setPanel('garage')}} key={raceStage} settings={{ ...save.settings, ...(displayedStage.campaign?{weather:'stage' as const,timeOfDay:'stage' as const}:{}) }} stage={displayedStage} bestSplits={save.stageRecords[displayedStage.id]?.bestSplits} bestTime={save.stageRecords[displayedStage.id]?.bestTime ?? null} vehicle={tunedVehicle(save.selectedVehicleId, save.upgrades[save.selectedVehicleId],save.setups[save.selectedVehicleId])} resume={save.activeRun?.stageId === displayedStage.id ? save.activeRun : undefined} onAutosave={autosave} worldReturn={save.exploration?.returnStage===displayedStage.id} onQuit={save.exploration?.returnStage===displayedStage.id?returnWorld:()=>setRacing(false)} onComplete={finish} onNext={save.exploration?.returnStage===displayedStage.id?returnWorld:displayedStage.campaign?nextStoryStage:undefined} reward={save.completedStages.includes(displayedStage.id)?Math.round(displayedStage.reward*.2):displayedStage.reward} /> : <MainMenu onFreeRoam={()=>setFreeRoam(true)} onMultiplayer={()=>setMultiplayer(true)} paused={!!panel||campaignBoard} onNew={()=>{const start=()=>{commit({...save,activeRun:null,activeStageId:'story-leaving',campaign:{...save.campaign,started:true,introStep:0,currentStageId:'story-leaving'}});setStoryMode('intro')};if(save.campaign.started)setConfirmation({title:'Restart the journey?',message:'Your current unfinished run will be replaced. Earned cars, credits and completed stages are kept.',accept:start});else start()}} onStart={startSelected} onOdyssey={enterCampaign} onCampaign={()=>setCampaignBoard(true)} onPanel={setPanel} save={save} muted={muted} onMute={() => updateSettings({ ...save.settings, muted: !muted })} selectedVehicle={tunedVehicle(save.selectedVehicleId, save.upgrades[save.selectedVehicleId],save.setups[save.selectedVehicleId])} />}
      {confirmationPanel}
      {campaignBoard&&<CampaignBoard campaign={save.campaign} onClose={()=>setCampaignBoard(false)} onSelect={stage=>{if(save.campaign.introStep<5){setCampaignBoard(false);enterCampaign()}else prepareStage(stage)}} onStory={()=>{setCampaignBoard(false);commit({...save,campaign:{...save.campaign,started:true,introStep:0}});setStoryMode('intro')}}/>}
      {panel && <GamePanel panel={panel} onClose={() => setPanel(null)} settings={save.settings} save={save} onSettings={updateSettings} onSelectVehicle={selectVehicle} onSelectStage={selectStage} onPurchaseVehicle={purchaseVehicle} onUpgradeVehicle={upgradeVehicle} onCustomize={customizeVehicle} onSetup={setupVehicle} onStoryStages={()=>{setPanel(null);setCampaignBoard(true)}} onStart={()=>{setPanel(null);startSelected()}} onStages={()=>setPanel('career')} />}
      {saveError && <p className="save-warning" role="status">Browser storage is unavailable. Progress will last for this session only.</p>}
      {audioFeedback}
    </>
  )
}
