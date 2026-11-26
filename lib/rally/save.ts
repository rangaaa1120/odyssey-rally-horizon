import { CAMPAIGN_STAGES, campaignUnlocked } from './campaign-data'
import { STAGES } from './stages'
import { starterVehicleIds, earnedVehicleIds, cleanUpgrades, type Upgrades } from './vehicles'
import {cleanAppearance,cleanSetup,type Appearance,type RallySetup} from './vehicle-options'
import {cleanExploration,type ExplorationSave} from './open-world-data'
export type RallySettings = { look?:import('./orbit-camera').LookSettings; detailedHUD?:boolean; touchSize?:'compact'|'large'; touchOpacity?:number; touchLayout?:'standard'|'mirrored'; steeringSensitivity?:number; aiDifficulty?: import('./rally-ai').AIDifficulty; quality: 'low' | 'medium' | 'high' | 'ultra'; volume: number; musicVolume?:number; engineVolume?:number; effectsVolume?:number; color: string; weather: 'stage' | 'clear' | 'cloudy' | 'rain' | 'heavy-rain' | 'mist' | 'dust'; timeOfDay: 'stage' | 'morning' | 'noon' | 'sunset' | 'night'; camera?: import('./camera').CameraMode; reducedMotion?: boolean; muted?: boolean }
export const defaultSettings: RallySettings = { look:{sensitivity:1,horizontal:1,vertical:1,invertY:false}, detailedHUD:false, touchSize:'compact', touchLayout:'standard', touchOpacity:.82, steeringSensitivity:1, aiDifficulty:'normal', quality: 'high', volume: 35, musicVolume:45, engineVolume:85, effectsVolume:75, color: '#d63d30', weather: 'stage', timeOfDay: 'stage', camera: 'close', muted: false, reducedMotion: false }
const cleanLook=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.max(.25,Math.min(2,value)):1
const KEY = 'odyssey-rally-v1'
export type StageRecord = { bestSplits?:number[]; bestTime: number; completed: boolean }
export type RunSave = { race?:import('./rally-ai').RaceSave;splits?:number[]; stageId: string; time: number; checkpoint: number; condition: number; launchTime?: number }
export type CampaignSave={started:boolean;introStep:number;completed:string[];currentStageId:string;endingSeen:boolean}
export const freshCampaign=():CampaignSave=>({started:false,introStep:0,completed:[],currentStageId:'story-leaving',endingSeen:false})
export type SaveData = {
  exploration?:ExplorationSave
  appearances:Record<string,Appearance>;setups:Record<string,RallySetup>
  campaign:CampaignSave
  settings: RallySettings; bestTime: number | null; runs: number; selectedVehicleId: string; unlockedVehicles: string[]
  credits: number; completedStages: string[]; stageRecords: Record<string, StageRecord>; upgrades: Record<string, Upgrades>; activeStageId: string; activeRun: RunSave | null
}
export function loadSave(readStorage = true): SaveData {
  const allVehicles = starterVehicleIds()
  const defaults: SaveData = { exploration:cleanExploration(), appearances:{},setups:{},campaign:freshCampaign(), settings: { ...defaultSettings }, bestTime: null, runs: 0, selectedVehicleId: 'spec-01', unlockedVehicles: allVehicles, credits: 0, completedStages: [], stageRecords: {}, upgrades: {}, activeStageId: 'alpine-pass', activeRun: null }
  if (!readStorage) return defaults
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!data || typeof data !== 'object') return defaults

    const unlockedVehicles = Array.isArray(data.unlockedVehicles)
      ? data.unlockedVehicles.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      : ['spec-01']

    const selectedVehicleId = typeof data.selectedVehicleId === 'string' && data.selectedVehicleId.length > 0
      ? data.selectedVehicleId
      : unlockedVehicles[0] ?? 'spec-01'

    const campaignCompleted=Array.isArray(data.campaign?.completed)?CAMPAIGN_STAGES.filter(s=>data.campaign.completed.includes(s.id)).map(s=>s.id):[]
    const campaignCurrent=CAMPAIGN_STAGES.find(s=>s.id===data.campaign?.currentStageId&&campaignUnlocked(s,campaignCompleted))
    return {
      exploration:cleanExploration(data.exploration),
      appearances:data.appearances&&typeof data.appearances==='object'?Object.fromEntries(Object.entries(data.appearances).map(([id,v])=>[id,cleanAppearance(v,data.settings?.color)])):{},
      setups:data.setups&&typeof data.setups==='object'?Object.fromEntries(Object.entries(data.setups).map(([id,v])=>[id,cleanSetup(v)])):{},
      campaign:{started:data.campaign?.started===true,introStep:Number.isFinite(data.campaign?.introStep)?Math.max(0,Math.min(5,Math.floor(data.campaign.introStep))):0,completed:campaignCompleted,currentStageId:campaignCurrent?.id??CAMPAIGN_STAGES.find(s=>!campaignCompleted.includes(s.id))?.id??CAMPAIGN_STAGES[11].id,endingSeen:data.campaign?.endingSeen===true},
      settings: {
        look:{sensitivity:cleanLook(data.settings?.look?.sensitivity),horizontal:cleanLook(data.settings?.look?.horizontal),vertical:cleanLook(data.settings?.look?.vertical),invertY:data.settings?.look?.invertY===true},
        detailedHUD: data.settings?.detailedHUD===true,
        steeringSensitivity: Number.isFinite(data.settings?.steeringSensitivity)?Math.max(.65,Math.min(1.35,data.settings.steeringSensitivity)):1,
        aiDifficulty: ['easy','normal','hard'].includes(data.settings?.aiDifficulty)?data.settings.aiDifficulty:'normal',
        touchSize: data.settings?.touchSize === 'large' ? 'large' : 'compact',
        touchLayout: data.settings?.touchLayout === 'mirrored' ? 'mirrored' : 'standard',
        touchOpacity: typeof data.settings?.touchOpacity === 'number' ? Math.min(1,Math.max(.45,data.settings.touchOpacity)) : .82,
        quality: data.settings?.quality === 'ultra' ? 'ultra' : data.settings?.quality === 'low' ? 'low' : data.settings?.quality==='medium'?'medium':'high',
        volume: Number.isFinite(data.settings?.volume) ? Math.max(0, Math.min(100, data.settings.volume)) : 35,
        musicVolume: Number.isFinite(data.settings?.musicVolume) ? Math.max(0, Math.min(100, data.settings.musicVolume)) : 45,
        engineVolume: Number.isFinite(data.settings?.engineVolume) ? Math.max(0, Math.min(100, data.settings.engineVolume)) : 85,
        effectsVolume: Number.isFinite(data.settings?.effectsVolume) ? Math.max(0, Math.min(100, data.settings.effectsVolume)) : 75,
        camera: ['chase','close','far','hood','cinematic','cockpit','cockpit-wide'].includes(data.settings?.camera) ? data.settings.camera : 'close',
        reducedMotion: data.settings?.reducedMotion === true,
        muted: data.settings?.muted === true,
        color: ['#d63d30', '#e4dfd1', '#467b89'].includes(data.settings?.color) ? data.settings.color : defaultSettings.color,
        weather: ['stage', 'clear', 'cloudy', 'rain', 'heavy-rain', 'mist', 'dust'].includes(data.settings?.weather) ? data.settings.weather : 'stage',
        timeOfDay: ['stage', 'morning', 'noon', 'sunset', 'night'].includes(data.settings?.timeOfDay) ? data.settings.timeOfDay : 'stage',
      },
      bestTime: Number.isFinite(data.bestTime) && data.bestTime > 0 ? data.bestTime : null,
      runs: Number.isInteger(data.runs) && data.runs >= 0 ? data.runs : 0,
      selectedVehicleId,
      unlockedVehicles: earnedVehicleIds({unlockedVehicles:Array.from(new Set([...allVehicles,...unlockedVehicles,selectedVehicleId])),campaign:{completed:campaignCompleted}}),
      credits: Number.isFinite(data.credits) && data.credits >= 0 ? Math.floor(data.credits) : 0,
      completedStages: Array.isArray(data.completedStages) ? Array.from(new Set(data.completedStages.filter((id: unknown): id is string => typeof id === 'string'))) : [],
      stageRecords: typeof data.stageRecords === 'object' && data.stageRecords ? Object.fromEntries(Object.entries(data.stageRecords).filter(([, value]) => typeof value === 'object' && value !== null && Number.isFinite((value as StageRecord).bestTime)).map(([id, value]) => [id, { bestTime: (value as StageRecord).bestTime, completed: Boolean((value as StageRecord).completed), ...(Array.isArray((value as StageRecord).bestSplits)&&(value as StageRecord).bestSplits!.every(t=>Number.isFinite(t)&&t>=0)?{bestSplits:(value as StageRecord).bestSplits}:{}) }])) : {},
      upgrades: typeof data.upgrades === 'object' && data.upgrades ? Object.fromEntries(Object.entries(data.upgrades).filter(([, value]) => typeof value === 'object' && value !== null).map(([id, value]) => [id, cleanUpgrades(value as Upgrades)])) : {},
      activeStageId: typeof data.activeStageId === 'string' && data.activeStageId ? data.activeStageId : 'alpine-pass',
      activeRun: data.activeRun && typeof data.activeRun === 'object' && typeof data.activeRun.stageId === 'string' && Number.isFinite(data.activeRun.time) && Number.isInteger(data.activeRun.checkpoint) && Number.isFinite(data.activeRun.condition) ? { ...(data.activeRun.race?.version===1?{race:data.activeRun.race}:{}), ...(Array.isArray(data.activeRun.splits)?{splits:data.activeRun.splits.map((t:unknown)=>typeof t==='number'&&Number.isFinite(t)&&t>=0?t:null)}:{}), ...(Number.isFinite(data.activeRun.launchTime)?{launchTime:Math.max(0,Math.min(7,data.activeRun.launchTime))}:{}), stageId: data.activeRun.stageId, time: Math.max(0, data.activeRun.time), checkpoint: Math.max(0, data.activeRun.checkpoint), condition: Math.max(15, Math.min(100, data.activeRun.condition)) } : null,
    }
  } catch { return defaults }
}
export function writeSave(data: SaveData): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true } catch { return false }
}
export function formatTime(time: number) {
  const minutes = Math.floor(time / 60).toString().padStart(2, '0')
  return `${minutes}:${(time % 60).toFixed(2).padStart(5, '0')}`
}
