import { samplePath, projectPath, type Path } from './folded-route'
import { CAMPAIGN_STAGES } from './campaign-data'
import {nearestRoad,worldHeight,worldSurface,worldRoadSample,safeWorldPose} from './open-world-data'
export type Surface = 'gravel' | 'dirt' | 'mud' | 'tarmac'
export type Knot = readonly [distance: number, x: number, height: number, width: number]
export type Stage = {
  openWorld?: boolean
  id: string; name: string; region: string; chapter: number; chapterName: string; biome: 'alpine' | 'desert' | 'jungle' | 'forest' | 'night'
  description: string; length: number; surface: Surface; weather: string; reward: number
  sky: string; ground: string; road: string; foliage: string; rock: string
  knots: readonly Knot[]; jumps: readonly number[]; gates: readonly number[]; mud?: readonly [number, number][]; tarmac?: readonly [number, number][]; camber?: readonly [number, number, number][]; rain?: boolean
  path?: Path
  campaign?: {order:number;difficulty:string;targetDuration:string;story:string;afterStory:string;unlock:string|null;music:string;ai:boolean;environment:string;sections:readonly {at:number;biome:string}[]}
  timeOfDay?: 'morning' | 'noon' | 'sunset' | 'night'
}
const alpine = { chapter: 0, chapterName: 'THE FIRST ASCENT', biome: 'alpine', region: 'Valdora Range', sky: '#a7b7b6', ground: '#94a47a', road: '#d1bd96', foliage: '#456c56', rock: '#a3a398', surface: 'gravel', weather: 'CLEAR' } as const
const desert = { chapter: 1, chapterName: 'THE RED EXPANSE', biome: 'desert', region: 'Sereva Canyon', sky: '#d5b394', ground: '#c99570', road: '#e1bf90', foliage: '#85875b', rock: '#b98063', surface: 'dirt', weather: 'DUST' } as const
const jungle = { chapter: 2, chapterName: 'THE LOST KINGDOM', biome: 'jungle', region: 'Ivara Basin', sky: '#8eaaa0', ground: '#739972', road: '#c1ad80', foliage: '#3d6d56', rock: '#8b9d8a', surface: 'dirt', weather: 'MIST' } as const
const forest = { chapter: 3, chapterName: 'INTO THE WILDS', biome: 'forest', region: 'Morrow Wood', sky: '#819492', ground: '#6c8866', road: '#967957', foliage: '#355d4b', rock: '#829082', surface: 'mud', weather: 'RAIN' } as const
const night = { chapter: 4, chapterName: 'BEYOND THE HORIZON', biome: 'night', region: 'Aster Summit', sky: '#283545', ground: '#7b8790', road: '#b4b2a3', foliage: '#405a60', rock: '#8996a1', surface: 'gravel', weather: 'DUSK' } as const
export const STAGES: readonly Stage[] = [
  { ...alpine, id: 'alpine-pass', name: 'ALPINE PASS', description: 'A welcoming climb through the pines. Find your rhythm on broad gravel bends.', length: 1200, reward: 400, tarmac: [[0,85],[1130,1200]], camber: [[280,430,.035],[840,1000,-.025]], knots: [[0,0,0,13],[100,30,3,13],[200,43,8,13],[300,38,14,12],[400,17,12,13],[475,0,8,14],[515,-16,5,14],[570,15,3,15],[600,2,2,14],[700,7,6,13],[800,13,11,12],[900,-2,15,13],[1000,-20,9,13],[1100,-40,5,14],[1200,-43,4,14]], jumps: [545], gates: [200,400,600,800,1000,1200] },
  { ...alpine, id: 'cloudline', name: 'CLOUDLINE RIDGE', description: 'A narrow high-altitude ascent, followed by a flowing downhill finish.', length: 1400, reward: 480, tarmac: [[0,55]], camber: [[440,650,-.035]], knots: [[0,0,8,12],[160,-35,20,11],[300,25,34,10],[440,65,45,10],[560,12,53,14],[600,-30,55,17],[635,-48,57,19],[665,-18,59,19],[700,8,60,17],[755,-40,58,14],[900,-15,49,12],[1060,45,31,13],[1240,20,16,13],[1400,-5,9,14]], jumps: [820], gates: [220,460,700,940,1180,1400] },
  { ...desert, id: 'redwater', name: 'REDWATER RUN', description: 'Fast open straights between sandstone towers. Carry speed over the dry riverbed.', length: 1500, reward: 520, camber: [[700,880,.025]], knots: [[0,0,4,16],[240,18,2,17],[420,42,7,15],[600,12,12,16],[680,36,10,15],[755,-12,6,15],[820,-55,4,14],[1020,-30,0,18],[1240,30,5,16],[1500,40,2,18]], jumps: [360,1080], gates: [250,500,750,1000,1250,1500] },
  { ...desert, id: 'echo-canyon', name: 'ECHO CANYON', description: 'Tight canyon walls open into a long descent. Straight dirt shoulders offer a risky shortcut.', length: 1300, reward: 550, camber: [[700,910,-.03]], knots: [[0,0,32,13],[140,35,34,11],[290,-30,25,10],[410,-65,21,14],[455,-80,20,20],[490,-30,19,22],[520,15,18,22],[550,-18,17,20],[610,-30,15,15],[760,50,10,10],[900,5,7,11],[1080,-35,1,13],[1300,0,-5,15]], jumps: [990], gates: [210,430,650,860,1080,1300] },
  { ...jungle, id: 'ivara-trail', name: 'IVARA TRAIL', description: 'Mist drifts through the canopy. Read the wet patches and keep the car balanced.', length: 1200, reward: 580, camber: [[620,800,.025]], knots: [[0,0,0,12],[140,-20,7,11],[300,28,14,10],[450,62,8,11],[610,10,4,12],[740,-35,10,10],[900,-10,18,11],[1040,30,9,11],[1200,12,3,13]], jumps: [530], mud: [[320,430],[880,990]], gates: [200,400,600,800,1000,1200] },
  { ...jungle, id: 'sunken-court', name: 'SUNKEN COURT', description: 'An ancient stone city, reclaimed by the forest. Thread the gateways and broken columns.', length: 1350, reward: 620, tarmac: [[0,60],[1180,1280]], camber: [[650,820,-.03]], knots: [[0,0,9,13],[180,45,7,12],[330,20,1,10],[490,-30,-3,11],[680,-65,6,12],[775,-12,13,13],[825,22,14,14],[870,-5,13,14],[980,45,8,11],[1170,5,2,12],[1350,-20,0,14]], jumps: [1100], mud: [[400,570]], gates: [220,450,670,900,1120,1350] },
  { ...forest, id: 'morrow-mire', name: 'MORROW MIRE', description: 'Rain, soft ground, and deep forest. Gentle inputs reward a clean line.', length: 1250, reward: 650, tarmac: [[0,65],[1190,1250]], camber: [[680,830,.025]], knots: [[0,0,0,13],[170,-40,5,12],[320,-12,12,11],[480,42,3,12],[650,10,-2,13],[800,-45,4,11],[980,-20,9,12],[1120,20,5,13],[1250,0,1,14]], jumps: [570], gates: [210,420,630,840,1050,1250] },
  { ...forest, id: 'timberline', name: 'TIMBERLINE DESCENT', description: 'A long, muddy descent with quick direction changes. Brake before the crest.', length: 1600, reward: 700, tarmac: [[0,70]], camber: [[400,570,-.025]], knots: [[0,0,75,13],[200,45,63,12],[400,-15,49,11],[580,-70,37,11],[800,-10,28,13],[990,55,20,14],[1040,70,17,19],[1080,25,15,22],[1110,-8,14,22],[1145,22,12,18],[1200,25,9,14],[1400,-30,3,14],[1600,0,-4,15]], jumps: [690,1310], gates: [260,530,800,1060,1330,1600] },
  { ...night, id: 'ember-ascent', name: 'EMBER ASCENT', sky: '#846b70', weather: 'SUNSET', description: 'The final climb beneath a fading sky. Technical roads lead above the clouds.', length: 1450, reward: 760, tarmac: [[0,80],[1310,1450]], camber: [[360,560,.03]], knots: [[0,0,0,12],[180,-45,14,11],[360,30,30,10],[520,80,41,10],[710,10,55,11],[850,-38,65,14],[895,-60,67,19],[930,-18,69,22],[960,20,70,22],[995,-20,71,18],[1100,-5,74,12],[1280,45,83,11],[1450,15,86,14]], jumps: [1190], gates: [240,480,720,960,1200,1450] },
  { ...night, id: 'last-horizon', name: 'THE LAST HORIZON', weather: 'NIGHT', description: 'Six gates beneath the stars. One final descent toward a horizon of your own.', length: 1800, reward: 1000, tarmac: [[0,70],[1640,1800]], camber: [[1070,1280,-.035]], knots: [[0,0,90,13],[220,40,83,12],[440,-35,69,11],[650,-75,58,10],[870,5,48,12],[1060,60,37,11],[1280,15,22,12],[1480,-40,10,13],[1640,-10,4,14],[1800,0,0,16]], jumps: [760,1540], gates: [300,600,900,1200,1500,1800] },
]
export const getStage = (id: string) => [...STAGES,...CAMPAIGN_STAGES].find(stage => stage.id === id) ?? STAGES[0]
export function withEnvironment(stage: Stage, settings: { weather: 'stage' | 'clear' | 'cloudy' | 'rain' | 'heavy-rain' | 'mist' | 'dust'; timeOfDay: 'stage' | 'morning' | 'noon' | 'sunset' | 'night' }): Stage {
  const nativeTime = stage.timeOfDay ?? (stage.weather === 'NIGHT' ? 'night' : ['SUNSET','DUSK'].includes(stage.weather) ? 'sunset' : stage.biome === 'desert' ? 'noon' : 'morning')
  const timeOfDay = settings.timeOfDay === 'stage' ? nativeTime : settings.timeOfDay
  const weather = settings.weather === 'stage' ? (['NIGHT','SUNSET','DUSK'].includes(stage.weather) ? 'CLEAR' : stage.weather) : settings.weather === 'heavy-rain' ? 'HEAVY_RAIN' : settings.weather.toUpperCase()
  const sky = timeOfDay === 'night'
    ? weather === 'HEAVY_RAIN' ? '#344653' : weather === 'RAIN' ? '#354b5a' : '#283d58'
    : timeOfDay === 'sunset'
      ? weather === 'HEAVY_RAIN' ? '#a9827c' : weather === 'RAIN' ? '#ba8e82' : '#d89a76'
      : timeOfDay === 'morning'
        ? weather === 'HEAVY_RAIN' ? '#a7bec3' : weather === 'RAIN' ? '#b4c9ca' : weather === 'CLOUDY' ? '#c4d4d3' : weather === 'MIST' ? '#d2dfd6' : weather === 'DUST' ? '#ddc294' : '#b9dce9'
        : weather === 'HEAVY_RAIN' ? '#9bb3bc' : weather === 'RAIN' ? '#acc2c5' : weather === 'CLOUDY' ? '#c5d6d5' : weather === 'MIST' ? '#ccddd6' : weather === 'DUST' ? '#dfc192' : '#91c6e7'
  return { ...stage, weather, timeOfDay, sky, rain: weather === 'RAIN' || weather === 'HEAVY_RAIN' }
}
export function route(stage: Stage, distance: number) {
  if(stage.openWorld)return worldRoadSample(distance)
  if(stage.path){const r=samplePath(stage.path,distance);return {...r,y:r.y+jumpHeight(stage,distance)}}
  const k = stage.knots
  let i = 0
  while (i < k.length - 2 && distance > k[i + 1][0]) i++
  const a = k[i], b = k[i + 1], before = k[Math.max(0,i-1)], after = k[Math.min(k.length-1,i+2)]
  const t = Math.max(0, Math.min(1, (distance-a[0])/(b[0]-a[0])))
  const interpolate = (axis: 1 | 2) => {
    const m0 = (b[axis]-before[axis])/(b[0]-before[0])*(b[0]-a[0])
    const m1 = (after[axis]-a[axis])/(after[0]-a[0])*(b[0]-a[0])
    return (2*t**3-3*t*t+1)*a[axis]+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*b[axis]+(t**3-t*t)*m1
  }
  let y = interpolate(2)
  for (const jump of stage.jumps) { const u = Math.abs(distance-jump)/13; if (u < 1) y += (1+Math.cos(u*Math.PI))*1.3 }
  const span=b[0]-a[0],m0=(b[1]-before[1])/(b[0]-before[0])*span,m1=(after[1]-a[1])/(after[0]-a[0])*span
  const slope=((6*t*t-6*t)*a[1]+(3*t*t-4*t+1)*m0+(-6*t*t+6*t)*b[1]+(3*t*t-2*t)*m1)/span,n=Math.hypot(slope,1)
  return { x: interpolate(1), y, z:-distance, width: a[3]+(b[3]-a[3])*t, distance, tx:slope/n,tz:-1/n,nx:1/n,nz:slope/n,heading:-Math.atan(slope) }
}
function jumpHeight(stage:Stage,d:number){let y=0;for(const jump of stage.jumps){const u=Math.abs(d-jump)/13;if(u<1)y+=(1+Math.cos(u*Math.PI))*1.3}return y}
export function locateRoute(stage:Stage,x:number,z:number){
  if(stage.openWorld)return nearestRoad(x,z)
  if(stage.path){const r=projectPath(stage.path,x,z);return {...r,y:r.y+jumpHeight(stage,r.distance)}}
  const r=route(stage,-z);return {...r,lateral:x-r.x,separation:Math.abs(x-r.x)}
}
export function roadPoint(stage:Stage,d:number,lateral=0){const r=route(stage,d);return {...r,x:r.x+r.nx*lateral,z:r.z+r.nz*lateral}}
export function terrainHeight(stage: Stage, x: number, z: number) {
  if(stage.openWorld)return worldHeight(x,z)
  if(stage.path){
    const r=locateRoute(stage,x,z),shoulder=Math.max(0,r.separation-r.width/2),blend=Math.min(1,shoulder/35)
    let bank=0;for(const [a,b,amount] of stage.camber??[])if(r.distance>a&&r.distance<b)bank+=amount*Math.sin(Math.PI*(r.distance-a)/(b-a))
    return r.y+Math.max(-r.width/2,Math.min(r.width/2,r.lateral))*bank*(1-blend)+blend*blend*(3-2*blend)*(5+(stage.biome==='alpine'?15:stage.biome==='desert'?11:8)*Math.sin(x*.018)*Math.cos(z*.014))+Math.min(1,shoulder/8)*Math.sin(x*.19)*Math.cos(z*.12)*.35
  }
  const r = route(stage,-z), lateral = Math.abs(x-r.x), shoulder = Math.max(0,lateral-r.width/2)
  const blend = Math.min(shoulder/24,1)
  const ridge = stage.biome === 'desert' ? 15 : stage.biome === 'night' || stage.biome === 'alpine' ? 23 : 8
  let bank=0
  for(const [a,b,amount] of stage.camber??[])if(-z>a&&-z<b)bank+=amount*Math.sin(Math.PI*(-z-a)/(b-a))
  return r.y + Math.max(-r.width/2,Math.min(r.width/2,x-r.x))*bank*(1-blend) + blend*blend*(3-2*blend)*(ridge*(.55+.45*Math.sin(z*.012+x*.019)) + Math.sin(x*.08)*Math.cos(z*.045)*2.4) + Math.min(shoulder/12,1)*Math.sin(x*.16)*Math.cos(z*.07)*.55
}
export function surfaceAt(stage: Stage, x: number, z: number): Surface {
  if(stage.openWorld)return worldSurface(x,z)
  const r = locateRoute(stage,x,z)
  if (r.separation<=r.width/2 && stage.tarmac?.some(([a,b]) => r.distance >= a && r.distance <= b)) return 'tarmac'
  if (stage.mud?.some(([a,b]) => r.distance >= a && r.distance <= b)) return 'mud'
  return r.separation>r.width/2 ? (stage.biome === 'forest' || stage.biome === 'jungle' ? 'mud' : 'dirt') : stage.surface
}
export function safePose(stage: Stage, checkpoint: number) {
  if(stage.openWorld){const p=safeWorldPose();return {...p,y:worldHeight(p.x,p.z)}}
  const distance = checkpoint ? stage.gates[Math.min(checkpoint-1,stage.gates.length-1)] + 4 : 0
  const r = route(stage,distance), ahead = route(stage,distance+1)
  return { x:r.x, y:r.y, z:r.z, heading:stage.path?r.heading:-Math.atan2(ahead.x-r.x,1) }
}
export type Point = { x:number; y:number; z:number }
export function crossesGate(stage: Stage, checkpoint: number, previous: Point, current: Point) {
  const distance = stage.gates[checkpoint]
  if(stage.path){
    if(distance===undefined)return false
    const gate=route(stage,distance),before=(previous.x-gate.x)*gate.tx+(previous.z-gate.z)*gate.tz,after=(current.x-gate.x)*gate.tx+(current.z-gate.z)*gate.tz
    if(before>=0||after<0)return false
    const t=-before/(after-before),x=previous.x+(current.x-previous.x)*t,z=previous.z+(current.z-previous.z)*t,y=previous.y+(current.y-previous.y)*t
    return Math.abs((x-gate.x)*gate.nx+(z-gate.z)*gate.nz)<=gate.width/2+1&&Math.abs(y-gate.y)<9
  }
  if (distance === undefined || -previous.z >= distance || -current.z < distance) return false
  const t = (-distance-previous.z)/(current.z-previous.z)
  const gate = route(stage,distance)
  return Math.abs(previous.x+(current.x-previous.x)*t-gate.x) <= gate.width/2 && Math.abs(previous.y+(current.y-previous.y)*t-gate.y) < 6
}
