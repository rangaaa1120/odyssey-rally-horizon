import type { Stage } from './stages'

export type Appearance={paint:string;secondary:string;wheelColor:string;wheelStyle:'rally'|'multi'|'disc';livery:'none'|'twin'|'side';number:number|null}
export type RallySetup={tires:'balanced'|'grip'|'loose';suspension:'soft'|'balanced'|'stiff';brakeBias:'front'|'balanced'|'rear';gearing:'acceleration'|'balanced'|'speed';rideHeight:'low'|'balanced'|'high'}
export const defaultAppearance=(paint='#d63d30'):Appearance=>({paint,secondary:paint,wheelColor:'#c6c9bd',wheelStyle:'rally',livery:'none',number:null})
export const defaultSetup=():RallySetup=>({tires:'balanced',suspension:'balanced',brakeBias:'balanced',gearing:'balanced',rideHeight:'balanced'})
export function cleanAppearance(value:unknown,paint='#d63d30'):Appearance{
  const d=defaultAppearance(paint),v=value&&typeof value==='object'?value as Partial<Appearance>:{}
  const color=(c:unknown,fallback:string)=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:fallback
  return {paint:color(v.paint,d.paint),secondary:color(v.secondary,d.secondary),wheelColor:color(v.wheelColor,d.wheelColor),wheelStyle:['rally','multi','disc'].includes(v.wheelStyle??'')?v.wheelStyle!:d.wheelStyle,livery:['none','twin','side'].includes(v.livery??'')?v.livery!:d.livery,number:typeof v.number==='number'&&Number.isFinite(v.number)?Math.max(1,Math.min(99,Math.round(v.number))):null}
}
export function cleanSetup(value:unknown):RallySetup{
  const d=defaultSetup(),v=value&&typeof value==='object'?value as Partial<RallySetup>:{}
  return {tires:['balanced','grip','loose'].includes(v.tires??'')?v.tires!:d.tires,suspension:['soft','balanced','stiff'].includes(v.suspension??'')?v.suspension!:d.suspension,brakeBias:['front','balanced','rear'].includes(v.brakeBias??'')?v.brakeBias!:d.brakeBias,gearing:['acceleration','balanced','speed'].includes(v.gearing??'')?v.gearing!:d.gearing,rideHeight:['low','balanced','high'].includes(v.rideHeight??'')?v.rideHeight!:d.rideHeight}
}
export function recommendSetup(stage:Stage):{setup:RallySetup;reason:string}{
  const mountain=stage.biome==='alpine'||stage.biome==='night'||/mountain|climb/i.test(stage.name)
  if(stage.surface==='tarmac')return {setup:{tires:'grip',suspension:'stiff',brakeBias:'front',gearing:mountain?'acceleration':'speed',rideHeight:'low'},reason:'Tarmac: firmer response and lower ride height. Front bias steadies braking.'}
  return {setup:{tires:'loose',suspension:mountain?'balanced':'soft',brakeBias:'front',gearing:mountain?'acceleration':'balanced',rideHeight:'high'},reason:`${stage.weather==='RAIN'?'Wet ':''}${stage.surface}: loose-surface tires and raised clearance. ${mountain?'Short gearing helps climbs; front bias steadies braking.':'Soft travel helps rough ground at the cost of sharper turn-in.'}`}
}
