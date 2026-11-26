import type { Stage, Surface } from './stages'

export type WorldRegion = 'home'|'forest'|'highlands'|'canyon'|'desert'|'coast'
export type WorldPoint = {x:number;z:number}
export const WORLD_LIMIT=2150
export const REGIONS:{id:WorldRegion;name:string;x:number;z:number;color:string}[]=[
 {id:'home',name:'HOME VALLEY',x:-1050,z:650,color:'#8fab79'},
 {id:'forest',name:'FOREST COUNTRY',x:-1100,z:-850,color:'#668b6b'},
 {id:'highlands',name:'HIGHLANDS',x:150,z:-1050,color:'#a2af88'},
 {id:'canyon',name:'ROCKY CANYON',x:1250,z:-650,color:'#c99778'},
 {id:'desert',name:'DESERT FRONTIER',x:1350,z:650,color:'#d4b58a'},
 {id:'coast',name:'COASTAL WILDERNESS',x:-100,z:1450,color:'#8dad99'},
]
export function regionAt(x:number,z:number){let best=REGIONS[0],distance=Infinity;for(const r of REGIONS){const d=(x-r.x)**2+(z-r.z)**2;if(d<distance){distance=d;best=r}}return best}
export const worldRandom=(seed:number)=>{const n=Math.sin(seed*127.1+311.7)*43758.5453;return n-Math.floor(n)}
const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
/** Shared physical and rendered height field. No route-projection seams at junctions. */
export function worldHeight(x:number,z:number){
 const ridge=95*Math.exp(-(((x-120)/1050)**2)-((z+1050)/550)**2),canyon=32*Math.exp(-(((x-1300)/650)**2)-((z+600)/650)**2)
 const hills=9*Math.sin(x*.0032)*Math.cos(z*.0027)+4*Math.sin((x+z)*.006)+2*Math.cos(z*.012-x*.004)
 const coast=smooth(1500,1810,z),shelf=26+ridge*(1+.13*Math.sin(x*.005))+canyon*(1+.2*Math.cos(z*.006))+hills
 return shelf*(1-coast)-15*coast+smooth(1800,2150,Math.abs(x))*55+smooth(1800,2150,-z)*55
}
type Node=WorldPoint&{id:string}
export const WORLD_NODES:Node[]=[
 ['home',-1100,650],['mill',-1450,100],['grove',-1250,-450],['forest',-1000,-950],['clearing',-1550,-1100],['lake',-500,-650],
 ['ridge',-350,-1250],['summit',250,-1350],['pass',650,-850],['canyon',1250,-850],['ruins',1650,-450],['wash',1000,-100],
 ['desert',1450,550],['mesa',1750,1050],['oasis',700,650],['coast',100,1400],['lighthouse',-500,1480],['orchard',-900,1150],
 ['crossing',-250,250],['field',-550,750],['falls',-700,-150],['lookout',300,-650],['old-garage',700,1150],['trail-end',-1550,-1550],
 ['timber-yard',-1850,-600],['watch-cabin',-1850,-1250],['quarry',1800,-1100],['quarry-pass',1250,-1450],
 ['dune-camp',1850,250],['salt-yard',1200,1420],['vineyard',-1550,1250],['harbour',200,1600],
].map(([id,x,z])=>({id:id as string,x:x as number,z:z as number}))
const nodeById=new Map(WORLD_NODES.map(n=>[n.id,n]))
type EdgeSpec=readonly [string,string,Surface,number,number,boolean?]
const LINKS:EdgeSpec[]=[
 ['home','mill','tarmac',11,-60],['mill','grove','gravel',10,-60],['grove','forest','dirt',9,65],['forest','ridge','gravel',10,65],
 ['ridge','summit','gravel',9,-60],['summit','pass','gravel',9,80],['pass','canyon','gravel',10,-75],['canyon','ruins','dirt',9,70],
 ['ruins','desert','gravel',11,70],['desert','mesa','dirt',10,-55],['mesa','old-garage','gravel',11,45],['old-garage','coast','tarmac',11,45],
 ['coast','lighthouse','tarmac',11,-25],['lighthouse','orchard','gravel',10,30],['orchard','home','tarmac',11,65],
 ['home','field','gravel',10,-40],['field','crossing','dirt',10,40],['crossing','falls','gravel',9,45],['falls','grove','dirt',9,40],
 ['falls','lake','mud',7,60],['lake','forest','dirt',9,35],['lake','lookout','gravel',9,-40],['lookout','pass','gravel',9,70],
 ['crossing','lookout','gravel',10,-40],['lookout','wash','dirt',9,60],['wash','canyon','dirt',8,-40],['wash','desert','gravel',10,45],
 ['crossing','oasis','gravel',11,70],['oasis','desert','dirt',10,-45],['oasis','old-garage','dirt',9,40],['field','coast','tarmac',10,-50],
 ['forest','clearing','dirt',6,50,true],['clearing','trail-end','mud',6,-45,true],['clearing','grove','dirt',6,-50,true],
 ['ridge','lookout','dirt',6,70,true],['wash','oasis','mud',7,-45,true],['field','orchard','dirt',6,30,true],
 // Appended IDs preserve every saved discovery and existing road identifier.
 ['grove','timber-yard','dirt',7,45,true],['timber-yard','watch-cabin','mud',6,-30,true],['watch-cabin','clearing','dirt',6,35,true],
 ['canyon','quarry','gravel',8,45],['quarry','quarry-pass','gravel',7,-40],['quarry-pass','pass','dirt',7,35,true],
 ['ruins','dune-camp','dirt',7,-30,true],['dune-camp','desert','dirt',8,40],['mesa','salt-yard','gravel',8,-30],['salt-yard','old-garage','gravel',9,25],
 ['home','vineyard','dirt',7,-35,true],['vineyard','orchard','gravel',8,30],['coast','harbour','tarmac',8,-15],['harbour','old-garage','gravel',8,30],
]
export type WorldRoad={id:string;a:string;b:string;surface:Surface;width:number;hidden:boolean;points:WorldPoint[];length:number;offset:number}
let offset=0
export const WORLD_ROADS:WorldRoad[]=LINKS.map(([a,b,surface,width,bend,hidden],i)=>{
 const start=nodeById.get(a)!,end=nodeById.get(b)!,dx=end.x-start.x,dz=end.z-start.z,length=Math.hypot(dx,dz),count=Math.ceil(length/8),points:WorldPoint[]=[]
 for(let j=0;j<=count;j++){const t=j/count,curve=Math.sin(Math.PI*t)*bend;points.push({x:start.x+dx*t-dz/length*curve,z:start.z+dz*t+dx/length*curve})}
 let measured=0;for(let j=1;j<points.length;j++)measured+=Math.hypot(points[j].x-points[j-1].x,points[j].z-points[j-1].z)
 const road={id:'road-'+i,a,b,surface,width,hidden:!!hidden,points,length:measured,offset};offset+=measured;return road
})
type Segment={road:WorldRoad;a:WorldPoint;b:WorldPoint;d:number;length:number}
const segments:Segment[]=[],bins=new Map<string,number[]>(),nearby=new Map<string,number[]>()
for(const road of WORLD_ROADS){let d=0;for(let i=1;i<road.points.length;i++){const a=road.points[i-1],b=road.points[i],length=Math.hypot(b.x-a.x,b.z-a.z),index=segments.length;segments.push({road,a,b,d,length});d+=length;for(let x=Math.floor(Math.min(a.x,b.x)/128);x<=Math.floor(Math.max(a.x,b.x)/128);x++)for(let z=Math.floor(Math.min(a.z,b.z)/128);z<=Math.floor(Math.max(a.z,b.z)/128);z++){const key=x+','+z;if(!bins.has(key))bins.set(key,[]);bins.get(key)!.push(index)}}}
export function nearestRoad(x:number,z:number){
 if(!Number.isFinite(x+z)){x=-1100;z=650}
 const bx=Math.floor(x/128),bz=Math.floor(z/128),key=bx+','+bz
 let candidates=nearby.get(key)
 if(!candidates){candidates=[];for(let i=bx-2;i<=bx+2;i++)for(let j=bz-2;j<=bz+2;j++)candidates.push(...bins.get(i+','+j)??[]);if(!candidates.length)candidates=segments.map((_,i)=>i);if(nearby.size>1024)nearby.clear();nearby.set(key,candidates)}
 let best=Infinity,chosen=segments[0],fraction=0
 for(const index of candidates){const s=segments[index],dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,t=Math.max(0,Math.min(1,((x-s.a.x)*dx+(z-s.a.z)*dz)/(s.length*s.length))),d=(x-s.a.x-t*dx)**2+(z-s.a.z-t*dz)**2;if(d<best){best=d;chosen=s;fraction=t}}
 const s=chosen,tx=(s.b.x-s.a.x)/s.length,tz=(s.b.z-s.a.z)/s.length,px=s.a.x+(s.b.x-s.a.x)*fraction,pz=s.a.z+(s.b.z-s.a.z)*fraction
 return {x:px,z:pz,y:worldHeight(px,pz),width:s.road.width,tx,tz,nx:-tz,nz:tx,heading:Math.atan2(-tx,-tz),distance:s.road.offset+s.d+fraction*s.length,along:s.d+fraction*s.length,lateral:(x-px)*-tz+(z-pz)*tx,separation:Math.sqrt(best),road:s.road}
}
export function worldSurface(x:number,z:number):Surface{const r=nearestRoad(x,z);return r.separation<r.width/2?r.road.surface:regionAt(x,z).id==='forest'&&Math.sin(x*.017)*Math.cos(z*.013)>.35?'mud':'dirt'}
export function worldRoadSample(distance:number){const s=segments.find(s=>s.road.offset+s.d+s.length>=distance)??segments[segments.length-1],t=Math.max(0,Math.min(1,(distance-s.road.offset-s.d)/s.length));return nearestRoad(s.a.x+(s.b.x-s.a.x)*t,s.a.z+(s.b.z-s.a.z)*t)}

export type LocationKind='service'|'viewpoint'|'memory'|'trail'|'ruin'|'event'|'trial'
export type WorldLocation=WorldPoint&{id:string;name:string;kind:LocationKind;node:string;description:string;stageId?:string}
const locations:[string,string,LocationKind,string,string,string?][]=[
 ['home-service','Grandfather’s Workshop','service','home','The old home workshop. Stop here to repair and prepare for the road.'],
 ['forest-view','Whispering Clearing','viewpoint','clearing','A quiet opening in the canopy, reached by a narrow woodland trail.'],
 ['ridge-view','Cloudline Overlook','viewpoint','summit','Six regions lie beyond this wind-carved ridge.'],
 ['canyon-view','Redwall Lookout','viewpoint','ruins','Sandstone terraces above the abandoned stone shelter.'],
 ['desert-view','Mesa at Sundown','viewpoint','mesa','An open horizon above the dunes.'],
 ['coast-view','Saltwind Beacon','viewpoint','lighthouse','An original coastal lookout, where the road meets the sea.'],
 ['home-view','Orchard Rise','viewpoint','orchard','A last glimpse of home before the climb.'],
 ['forest-memory','The Faded Rally Plate','memory','trail-end','Grandfather’s number plate, left near the old timing hut.'],
 ['ridge-memory','A Marshal’s Notebook','memory','ridge','Names and split times from a rally long before your own.'],
 ['coast-memory','The Final Photograph','memory','old-garage','A photograph of two friends and the road they never finished.'],
 ['old-service','Salt Road Garage','service','old-garage','An abandoned roadside garage restored as a quiet service stop.'],
 ['forest-trail','Mossbank Shortcut','trail','falls','A muddy crossing links the valley to the forest.'],
 ['canyon-ruin','Old Rally Control','ruin','canyon','The weathered pillars of a former rally control.'],
 ['valley-trial','Valley Practice Trial','trial','field','Optional timed Alpine Pass event; return here afterward.','alpine-pass'],
 ['desert-trial','Frontier Practice Trial','trial','oasis','Optional timed Redwater event; return here afterward.','redwater'],
]
const campaign=[['leaving','LEAVING','home'],['into-the-forest','INTO THE FOREST','forest'],['mountain-road','MOUNTAIN ROAD','pass'],['rain-run','RAIN RUN','lake'],['canyon-run','CANYON RUN','canyon'],['the-long-climb','THE LONG CLIMB','ridge'],['desert-crossing','DESERT CROSSING','desert'],['desert-night','DESERT NIGHT','mesa'],['coastal-run','COASTAL RUN','coast'],['the-old-rally-route','THE OLD RALLY ROUTE','old-garage'],['the-unfinished-road','THE UNFINISHED ROAD','lookout'],['the-odyssey','THE ODYSSEY','orchard']]
for(const [id,name,node] of campaign){const stageId=id==='the-long-climb'?'long-climb':id==='the-old-rally-route'?'old-rally-route':id==='the-unfinished-road'?'unfinished-road':id;locations.push(['event-'+id,name,'event',node,'Enter the original campaign rally. Ordered checkpoints, AI, times and rewards are preserved.','story-'+stageId])}
locations.push(
 ['timber-yard','Pinecut Timber Yard','trail','timber-yard','Stacked timber and a muddy haul road connect two woodland trails.'],
 ['watch-cabin','Northwatch Cabin','trail','watch-cabin','A sheltered forestry cabin at the end of the old timber climb.'],
 ['quarry','Redstone Quarry','ruin','quarry','Broken quarry walls and rock terraces beside a loose-gravel loop.'],
 ['quarry-pass','Quarry Pass Control','trail','quarry-pass','An abandoned rally shelter on the rough ridge connection.'],
 ['dune-camp','Dune Survey Camp','trail','dune-camp','A weathered survey shelter along the eastern desert trail.'],
 ['salt-yard','Saltworks Service Yard','service','salt-yard','A coastal workshop on the new southern gravel loop.'],
 ['vineyard','Valley Farmstead','trail','vineyard','Fenced meadows, cabins and a narrow farm approach.'],
 ['harbour','Southshore Landing','trail','harbour','A coastal timber lookout at the end of the harbour road.'],
)
export const WORLD_LOCATIONS:WorldLocation[]=locations.map(([id,name,kind,node,description,stageId],i)=>{const n=nodeById.get(node)!;const angle=i*2.4;return {id,name,kind,node,description,stageId,x:n.x+Math.cos(angle)*14,z:n.z+Math.sin(angle)*14}})
export const OPEN_WORLD_STAGE:Stage={id:'free-roam',openWorld:true,name:'THE OPEN ROAD',region:'ODYSSEY WILDERNESS',chapter:0,chapterName:'FREE ROAM',biome:'alpine',description:'Six regions. Your own way home.',length:offset,surface:'gravel',weather:'CLEAR',timeOfDay:'morning',reward:0,sky:'#b1c7c8',ground:'#89947b',road:'#b5aa92',foliage:'#46624b',rock:'#919186',knots:[[0,-1100,worldHeight(-1100,650),11],[offset,-1100,worldHeight(-1100,650),11]],jumps:[],gates:[]}

export type WorldPose=WorldPoint&{heading:number}
export type ExplorationSave={version:1;position:WorldPose;region:WorldRegion;discovered:string[];roads:string[];completed:string[];destination:string|null;returnStage:string|null}
export function safeWorldPose(value?:Partial<WorldPose>):WorldPose{
 let x=value?.x??-1100,z=value?.z??650,heading=value?.heading??0
 if(!Number.isFinite(x+z+heading)||Math.abs(x)>WORLD_LIMIT||Math.abs(z)>WORLD_LIMIT||worldHeight(x,z)<0){x=-1100;z=650;heading=0}
 // Resume on a real road centre, away from all scenery collision placements.
 const r=nearestRoad(x,z);return {x:r.x,z:r.z,heading:Number.isFinite(heading)?Math.atan2(Math.sin(heading),Math.cos(heading)):r.heading}
}
export function cleanExploration(raw?:Partial<ExplorationSave>|null):ExplorationSave{
 const position=safeWorldPose(raw?.position),ids=new Set(WORLD_LOCATIONS.map(l=>l.id)),roads=new Set(WORLD_ROADS.map(r=>r.id))
 const clean=(list:unknown,valid:Set<string>)=>Array.isArray(list)?Array.from(new Set(list.filter((id):id is string=>typeof id==='string'&&valid.has(id)))):[]
 return {version:1,position,region:regionAt(position.x,position.z).id,discovered:Array.from(new Set(['home-service',...clean(raw?.discovered,ids)])),roads:clean(raw?.roads,roads),completed:clean(raw?.completed,new Set(['all-viewpoints','family-memories','six-regions',...WORLD_LOCATIONS.filter(l=>l.stageId).map(l=>l.id)])),destination:raw?.destination&&ids.has(raw.destination)?raw.destination:null,returnStage:raw?.returnStage&&WORLD_LOCATIONS.some(l=>l.stageId===raw.returnStage)?raw.returnStage:null}
}
/** Dijkstra follows authored edges, including partial start/end edges. No straight-line shortcuts. */
export function navigateWorld(from:WorldPoint,to:WorldLocation,knownRoads:readonly string[]){
 const start=nearestRoad(from.x,from.z),destination=nodeById.get(to.node)!,cost=new Map<string,number>(),previous=new Map<string,{node:string;road:WorldRoad}>(),open=new Set(WORLD_NODES.map(n=>n.id))
 cost.set(start.road.a,start.along);cost.set(start.road.b,start.road.length-start.along)
 while(open.size){let id:string|undefined,best=Infinity;for(const n of open){const c=cost.get(n)??Infinity;if(c<best){best=c;id=n}}if(!id)break;open.delete(id);if(id===to.node)break;for(const road of WORLD_ROADS){if(road.hidden&&!knownRoads.includes(road.id)&&road.id!==start.road.id)continue;const next=road.a===id?road.b:road.b===id?road.a:null;if(!next||!open.has(next))continue;const candidate=best+road.length;if(candidate<(cost.get(next)??Infinity)){cost.set(next,candidate);previous.set(next,{node:id,road})}}}
 if(!cost.has(to.node))return null
 const legs:{road:WorldRoad;forward:boolean}[]=[];let root=to.node
 while(previous.has(root)){const p=previous.get(root)!;legs.unshift({road:p.road,forward:p.road.a===p.node});root=p.node}
 const forward=root===start.road.b,first=start.road.points.filter(p=>{const projected=nearestOnRoadDistance(start.road,p);return forward?projected>=start.along:projected<=start.along})
 if(!forward)first.reverse()
 const points:WorldPoint[]=[{x:start.x,z:start.z},...first]
 for(const leg of legs)points.push(...(leg.forward?leg.road.points:[...leg.road.points].reverse()))
 points.push(destination)
 return {points,distance:cost.get(to.node)!+start.separation,roadIds:[start.road.id,...legs.map(l=>l.road.id)]}
}
function nearestOnRoadDistance(road:WorldRoad,p:WorldPoint){const i=road.points.indexOf(p);return i/(road.points.length-1)*road.length}

export class Exploration {
 readonly discovered:Set<string>;readonly roads:Set<string>;readonly completed:Set<string>;private regions=new Set<WorldRegion>();private lastRoad='';position:WorldPose;destination:string|null
 constructor(save?:Partial<ExplorationSave>){const data=cleanExploration(save);this.discovered=new Set(data.discovered);this.roads=new Set(data.roads);this.completed=new Set(data.completed);this.position=data.position;this.destination=data.destination;for(const id of this.discovered){const l=WORLD_LOCATIONS.find(l=>l.id===id);if(l)this.regions.add(regionAt(l.x,l.z).id)}}
 update(x:number,z:number,heading:number){
  const r=nearestRoad(x,z),region=regionAt(x,z);this.regions.add(region.id);this.position={x,z,heading};let notice=''
  if(r.separation<r.width/2+7){if(!this.roads.has(r.road.id)&&r.road.hidden)notice='HIDDEN TRAIL MAPPED';this.roads.add(r.road.id);this.lastRoad=r.road.id}
  for(const l of WORLD_LOCATIONS){if(this.discovered.has(l.id)||Math.hypot(x-l.x,z-l.z)>(l.kind==='memory'?12:32))continue;this.discovered.add(l.id);notice=(l.kind==='memory'?'MEMORY FOUND · ':'DISCOVERED · ')+l.name}
  const award=(id:string,condition:boolean,label:string)=>{if(condition&&!this.completed.has(id)){this.completed.add(id);notice='EXPLORATION COMPLETE · '+label}}
  award('all-viewpoints',WORLD_LOCATIONS.filter(l=>l.kind==='viewpoint').every(l=>this.discovered.has(l.id)),'SIX HORIZONS')
  award('family-memories',WORLD_LOCATIONS.filter(l=>l.kind==='memory').every(l=>this.discovered.has(l.id)),'THE FAMILY ALBUM')
  // Landmark-based region visits remain reconstructible from discoveries after saving.
  award('six-regions',REGIONS.every(r=>WORLD_LOCATIONS.some(l=>this.discovered.has(l.id)&&regionAt(l.x,l.z).id===r.id)),'ALL SIX REGIONS')
  return notice
 }
 nearby(x:number,z:number){return WORLD_LOCATIONS.filter(l=>Math.hypot(x-l.x,z-l.z)<35).sort((a,b)=>Math.hypot(x-a.x,z-a.z)-Math.hypot(x-b.x,z-b.z))}
 snapshot():ExplorationSave{return {version:1,position:{...this.position},region:regionAt(this.position.x,this.position.z).id,discovered:[...this.discovered],roads:[...this.roads],completed:[...this.completed],destination:this.destination,returnStage:null}}
}
