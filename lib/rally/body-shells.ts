import * as THREE from 'three'
import {sculptedBody} from './sculpted-body'
import {getVehicle} from './vehicles'
import {vehicleDimensions} from './vehicle-dimensions'

export type BodyFamily='hatch'|'box'|'sedan'|'gt'|'heavy'|'truck'|'classic4x4'|'prototype'
export type Shell={
  family:BodyFamily; nose:number; tail:number; belt:number; roof:number; side:number; roofWidth:number
  glassFront:number; roofFront:number; roofRear:number; glassRear:number
  noseWidth:number; tailWidth:number; noseHeight:number; tailHeight:number; wing:number
}
// Authored silhouettes, not stat/color variants. Axles remain at +/-1.25 so the
// existing suspension, steering and physical wheelbase stay exactly aligned.
export const BODY_SHELLS:Record<string,Shell>={
  'spec-01':{family:'hatch',nose:-2.00,tail:1.82,belt:1.04,roof:1.56,side:.91,roofWidth:.71,glassFront:-.82,roofFront:-.38,roofRear:.96,glassRear:1.65,noseWidth:.84,tailWidth:.88,noseHeight:.88,tailHeight:1.02,wing:1.63},
  'swift-02':{family:'hatch',nose:-1.88,tail:1.73,belt:.98,roof:1.40,side:.89,roofWidth:.66,glassFront:-.88,roofFront:-.32,roofRear:.72,glassRear:1.46,noseWidth:.82,tailWidth:.83,noseHeight:.80,tailHeight:.93,wing:1.47},
  'rover-03':{family:'heavy',nose:-2.13,tail:2.15,belt:1.18,roof:1.88,side:.93,roofWidth:.79,glassFront:-.76,roofFront:-.53,roofRear:1.54,glassRear:1.83,noseWidth:.89,tailWidth:.90,noseHeight:1.04,tailHeight:1.15,wing:0},
  'apex-04':{family:'prototype',nose:-2.22,tail:2.10,belt:.93,roof:1.23,side:.94,roofWidth:.56,glassFront:-.82,roofFront:-.31,roofRear:.52,glassRear:1.11,noseWidth:.84,tailWidth:.93,noseHeight:.76,tailHeight:.88,wing:1.24},
  'falcon-rs4':{family:'hatch',nose:-2.03,tail:1.91,belt:1.07,roof:1.69,side:.92,roofWidth:.74,glassFront:-.93,roofFront:-.42,roofRear:1.03,glassRear:1.75,noseWidth:.85,tailWidth:.89,noseHeight:.91,tailHeight:1.04,wing:1.76},
  'vortex-xr':{family:'sedan',nose:-2.23,tail:2.17,belt:1.08,roof:1.58,side:.93,roofWidth:.71,glassFront:-.81,roofFront:-.26,roofRear:.78,glassRear:1.41,noseWidth:.85,tailWidth:.89,noseHeight:.87,tailHeight:1.02,wing:1.43},
  'strada-hf':{family:'box',nose:-1.89,tail:1.86,belt:1.04,roof:1.65,side:.91,roofWidth:.75,glassFront:-.94,roofFront:-.76,roofRear:1.21,glassRear:1.62,noseWidth:.89,tailWidth:.88,noseHeight:1.00,tailHeight:1.02,wing:1.74},
  'auron-qr':{family:'box',nose:-2.27,tail:2.03,belt:1.05,roof:1.48,side:.94,roofWidth:.72,glassFront:-.60,roofFront:-.36,roofRear:.53,glassRear:1.40,noseWidth:.90,tailWidth:.88,noseHeight:.95,tailHeight:1.00,wing:1.22},
  'raven-911r':{family:'gt',nose:-2.04,tail:2.12,belt:1.00,roof:1.49,side:.91,roofWidth:.66,glassFront:-.90,roofFront:-.54,roofRear:.26,glassRear:1.78,noseWidth:.77,tailWidth:.92,noseHeight:.78,tailHeight:.96,wing:1.10},
  'kairo-gt':{family:'gt',nose:-2.40,tail:1.95,belt:1.00,roof:1.39,side:.93,roofWidth:.66,glassFront:-.25,roofFront:.18,roofRear:.91,glassRear:1.56,noseWidth:.83,tailWidth:.86,noseHeight:.82,tailHeight:.95,wing:1.17},
  'titan-grx':{family:'sedan',nose:-2.30,tail:2.23,belt:1.13,roof:1.68,side:.95,roofWidth:.77,glassFront:-.88,roofFront:-.32,roofRear:.98,glassRear:1.64,noseWidth:.89,tailWidth:.92,noseHeight:1.00,tailHeight:1.11,wing:1.53},
  'raptor-gt':{family:'gt',nose:-2.39,tail:2.20,belt:.97,roof:1.30,side:.95,roofWidth:.60,glassFront:-.58,roofFront:.04,roofRear:.54,glassRear:1.49,noseWidth:.83,tailWidth:.91,noseHeight:.76,tailHeight:.89,wing:1.26},
  'atlas-x4':{family:'truck',nose:-2.18,tail:2.05,belt:1.22,roof:2.05,side:.93,roofWidth:.77,glassFront:-.61,roofFront:-.23,roofRear:.78,glassRear:1.10,noseWidth:.88,tailWidth:.91,noseHeight:1.12,tailHeight:1.12,wing:0},
  'terra-4x':{family:'classic4x4',nose:-1.96,tail:1.91,belt:1.13,roof:1.91,side:.91,roofWidth:.77,glassFront:-.72,roofFront:-.58,roofRear:1.40,glassRear:1.61,noseWidth:.85,tailWidth:.89,noseHeight:1.06,tailHeight:1.13,wing:0},
  'ridgeback-x':{family:'truck',nose:-2.26,tail:2.47,belt:1.23,roof:1.90,side:.94,roofWidth:.77,glassFront:-.87,roofFront:-.52,roofRear:.49,glassRear:.70,noseWidth:.88,tailWidth:.93,noseHeight:1.10,tailHeight:1.15,wing:0},
  'overland-80':{family:'classic4x4',nose:-2.04,tail:2.30,belt:1.22,roof:2.04,side:.94,roofWidth:.81,glassFront:-1.02,roofFront:-.89,roofRear:1.78,glassRear:2.00,noseWidth:.88,tailWidth:.93,noseHeight:1.17,tailHeight:1.22,wing:0},
}
export function buildShell(id:string,parent:THREE.Group,paint:string,material:(color:string)=>THREE.MeshStandardMaterial,brake:THREE.MeshStandardMaterial,utility:boolean){
  return sculptedBody(id,bodyShell(id),parent,paint,material,brake,utility)
}
// Every overhang must contain the full arch return, including short-wheelbase
// cars whose tires retain their circular diameter when the shell is shortened.
export function bodyShell(id:string):Shell{
  const p=BODY_SHELLS[id]??BODY_SHELLS['spec-01'],d=vehicleDimensions(getVehicle(id)),reach=(d.radius+.095)*d.zRatio+.035
  const bottom=getVehicle(id).body==='utility'?.51:.34
  return {...p,nose:Math.min(p.nose,-1.25-reach),tail:Math.max(p.tail,1.25+reach),noseHeight:Math.max(p.noseHeight,bottom+.28),tailHeight:Math.max(p.tailHeight,bottom+.28)}
}
