import { cleanSetup, type RallySetup } from './vehicle-options'
export type Upgrade = 'engine' | 'grip' | 'suspension' | 'transmission' | 'brakes' | 'weight'
export type Upgrades = {engine:number;grip:number;suspension:number;transmission?:number;brakes?:number;weight?:number}
export const UPGRADE_KEYS:Upgrade[]=['engine','transmission','suspension','grip','brakes','weight']
export const cleanUpgrades=(v:Partial<Upgrades>={}):Upgrades=>Object.fromEntries(UPGRADE_KEYS.map(k=>[k,Number.isFinite(v[k])?Math.max(0,Math.min(5,Math.floor(v[k]!))):0])) as Upgrades
export type Vehicle = { tireCompound?:'balanced'|'grip'|'loose';tireTraction?:number;shiftDuration?:number;steerResponse?:number;brakeRotation?:number;rideHeight?:number;tractionLimit?:number; id:string; name:string; description:string; price:number; power:number; mass:number; acceleration:number; topSpeed:number; brake:number; grip:number; suspension:number; offroad:number; wheelbase:number; width:number; body:'hatch'|'compact'|'utility'|'coupe'; class:string; drive:'AWD'|'FWD'|'RWD'; torque:number; gears:number; redline:number; engineResponse:number; visualScale:number; style:'standard'|'classic'|'sport'|'raid'; unlockStage:number }
const LEGACY = [
  {id:'spec-01',name:'RALLY SPEC 01',description:'The original. Balanced all-wheel drive, dependable grip, and room to find your limit.',price:0,power:280,mass:1200,acceleration:16,topSpeed:44,brake:29,grip:6.8,suspension:1,offroad:.74,wheelbase:2.5,width:1.9,body:'hatch'},
  {id:'swift-02',name:'SWIFT 02',description:'Short wheelbase. Light on its feet. A nimble compact built for technical stages.',price:900,power:245,mass:940,acceleration:18,topSpeed:42,brake:32,grip:7.5,suspension:.85,offroad:.66,wheelbase:2.15,width:1.7,body:'compact'},
  {id:'rover-03',name:'ROVER 03',description:'Long travel and sure-footed traction. A rugged machine for mud, rough shoulders, and big landings.',price:1500,power:330,mass:1580,acceleration:14,topSpeed:40,brake:27,grip:6.3,suspension:1.45,offroad:.94,wheelbase:2.9,width:2.15,body:'utility'},
  {id:'apex-04',name:'APEX 04',description:'Low, wide, and fast. A technical rally coupe that rewards a committed line.',price:2300,power:380,mass:1120,acceleration:20,topSpeed:53,brake:34,grip:8.2,suspension:.75,offroad:.60,wheelbase:2.7,width:2.05,body:'coupe'},
]
const originals:Vehicle[]=LEGACY.map(v=>({...v,body:v.body as Vehicle['body'],class:'Original rally',drive:'AWD',torque:360,gears:6,redline:7200,engineResponse:1,visualScale:v.body==='utility'?1.08:1,style:'standard',unlockStage:0}))
// Shared controller coefficients, metres/second and SI mass. Existing four tunes remain unchanged.
function roster(id:string,name:string,body:Vehicle['body'],drive:Vehicle['drive'],power:number,mass:number,torque:number,topSpeed:number,brake:number,grip:number,suspension:number,offroad:number,wheelbase:number,width:number,gears:number,redline:number,style:Vehicle['style'],unlockStage:number,price:number,description:string):Vehicle{
  return {id,name,body,drive,power,mass,torque,topSpeed:topSpeed/3.6,brake,grip,suspension,offroad,wheelbase,width,gears,redline,style,unlockStage,price,description,
    class:body==='utility'?'Cross-country':style==='classic'?'Heritage rally':body==='coupe'?'Rally GT':'Rally special',
    acceleration:Math.round(power/mass*68*10)/10,engineResponse:Math.max(.8,Math.min(1.18,torque/mass*3.2)),visualScale:body==='utility'?1.12:body==='coupe'?.96:1}
}
export const VEHICLES:readonly Vehicle[]=[...originals,
  roster('falcon-rs4','Falcon RS4','hatch','AWD',285,1220,390,174,30,7.1,1,.78,2.52,1.9,6,7200,'sport',0,0,'A composed all-rounder: progressive torque, planted gravel grip and forgiving travel.'),
  roster('vortex-xr','Vortex Evo-XR','hatch','AWD',355,1310,470,198,32,7.6,.92,.76,2.65,1.98,6,7600,'sport',2,1100,'Strong mid-range punch and a wide stance for fast mixed-surface stages.'),
  roster('strada-hf','Strada HF','compact','FWD',215,910,265,162,31,7.7,.86,.68,2.18,1.72,5,7400,'classic',1,700,'Light, short and eager to change direction. Front-drive traction rewards a tidy exit.'),
  roster('auron-qr','Auron Quattro-R','hatch','AWD',310,1340,440,185,30,7,1.12,.85,2.64,1.99,5,6800,'classic',3,1300,'A square-shouldered heritage machine with generous travel and a broad torque band.'),
  roster('raven-911r','Raven 911R','coupe','RWD',330,1110,370,205,33,7.4,.83,.62,2.42,1.87,6,7800,'classic',4,1600,'A compact rear-drive GT. Gentle throttle keeps its lively rear axle in line.'),
  roster('kairo-gt','Kairo GT','coupe','RWD',370,1290,425,215,34,8,.74,.59,2.72,2.01,6,8000,'sport',5,1900,'Low and precise on tarmac, with firm suspension and strong high-speed braking.'),
  roster('titan-grx','Titan GT-RX','coupe','AWD',440,1570,570,226,32,7.6,.95,.69,2.85,2.12,6,7400,'sport',7,2500,'A heavy, powerful long-wheelbase GT that settles into sweeping corners.'),
  roster('raptor-gt','Raptor GT','coupe','RWD',415,1380,505,232,33,7.3,.88,.64,2.8,2.06,6,7600,'sport',8,2800,'Long-legged and responsive. Brake early, then use its torque through open exits.'),
  roster('atlas-x4','Atlas X4','utility','AWD',315,1620,520,159,27,6.6,1.5,.97,2.9,2.14,5,6000,'raid',2,1200,'A rough-road specialist with supple travel, low gearing and dependable mud traction.'),
  roster('terra-4x','Terra 4X','utility','AWD',290,1470,465,154,28,6.9,1.4,.95,2.65,2.02,5,6200,'raid',3,1400,'A shorter cross-country wagon, nimble over crests without losing loose-surface composure.'),
  roster('ridgeback-x','Ridgeback X','utility','AWD',365,1770,610,178,28,6.4,1.62,.99,3.02,2.2,6,6100,'raid',6,2100,'Long suspension travel and a broad footprint carry speed over broken terrain.'),
  roster('overland-80','Overland 80','utility','AWD',275,1840,530,147,26,6.2,1.7,1,3.1,2.17,5,5800,'classic',4,1700,'A patient expedition classic: heavy, stable and exceptionally sure-footed off the road.'),
]
export const starterVehicleIds=()=>VEHICLES.filter(v=>v.unlockStage===0).map(v=>v.id)
type Progress={unlockedVehicles:string[];campaign:{completed:string[]}}
export const vehicleUnlocked=(v:Vehicle,save:Progress)=>save.unlockedVehicles.includes(v.id)||v.unlockStage===0||save.campaign.completed.length>=v.unlockStage
export const unlockDescription=(v:Vehicle)=>v.unlockStage===0?'Available now':`Complete story stage ${v.unlockStage} or purchase for ${v.price} CR`
export const earnedVehicleIds=(save:Progress)=>Array.from(new Set([...save.unlockedVehicles,...VEHICLES.filter(v=>vehicleUnlocked(v,save)).map(v=>v.id)]))
export const getVehicle = (id:string) => VEHICLES.find(vehicle=>vehicle.id===id) ?? VEHICLES[0]
export const emptyUpgrades = (): Upgrades => ({engine:0,grip:0,suspension:0,transmission:0,brakes:0,weight:0})
export const upgradeCost = (level:number) => 250*(level+1)
export function tunedVehicle(id:string, upgrades:Upgrades=emptyUpgrades(), setup?:RallySetup):Vehicle {
  const v=getVehicle(id),u=cleanUpgrades(upgrades),s=cleanSetup(setup),weight=u.weight??0,massRatio=1-weight*.025
  const gearing=s.gearing==='acceleration'?1.09:s.gearing==='speed'?.92:1
  const grip=s.tires==='grip'?1.11:s.tires==='loose'?.96:1
  const travel=s.suspension==='soft'?1.18:s.suspension==='stiff'?.87:1
  const height=s.rideHeight==='high'?.085:s.rideHeight==='low'?-.045:0
  return {...v,
    power:Math.round(v.power*(1+u.engine*.07)),torque:Math.round(v.torque*(1+u.engine*.07)),
    mass:Math.round(v.mass*massRatio),acceleration:v.acceleration*(1+u.engine*.07)/massRatio*gearing,
    tractionLimit:v.acceleration/massRatio*gearing,
    topSpeed:v.topSpeed*(1+u.engine*.035)/gearing*(s.tires==='loose'?.97:1),
    grip:v.grip*(1+u.grip*.08)*grip,
    suspension:v.suspension*(1+u.suspension*.12)*travel*(height>0?1.06:height<0?.96:1),
    offroad:Math.min(1,Math.max(.35,v.offroad+u.suspension*.035+(s.tires==='loose'?.12:s.tires==='grip'?-.1:0)+(height>0?.035:height<0?-.05:0))),
    brake:v.brake*(1+(u.brakes??0)*.065)/massRatio,
    shiftDuration:.22*(1-(u.transmission??0)*.065),
    steerResponse:(1+weight*.008)*(s.suspension==='soft'?.95:s.suspension==='stiff'?1.04:1)*(height>0?.97:height<0?1.02:1),
    tireCompound:s.tires,tireTraction:1+u.grip*.025,
    brakeRotation:s.brakeBias==='front'?.55:s.brakeBias==='rear'?1.55:1,rideHeight:height,
  }
}
