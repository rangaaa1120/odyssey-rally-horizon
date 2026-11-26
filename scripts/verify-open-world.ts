import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import * as THREE from 'three'
import {WORLD_NODES,WORLD_ROADS,WORLD_LOCATIONS,REGIONS,OPEN_WORLD_STAGE,nearestRoad,worldHeight,worldSurface,navigateWorld,cleanExploration,safeWorldPose,Exploration} from '../lib/rally/open-world-data'
import {OpenWorld} from '../lib/rally/open-world'
import {CAMPAIGN_STAGES,campaignUnlocked} from '../lib/rally/campaign-data'
import {getStage,terrainHeight,withEnvironment} from '../lib/rally/stages'
import {createState,stepPhysics,needsRecovery} from '../lib/rally/physics'
import {VEHICLES} from '../lib/rally/vehicles'
import {loadSave,writeSave} from '../lib/rally/save'
import {readFileSync} from 'node:fs'

const known=WORLD_ROADS.map(r=>r.id),seen=new Set([WORLD_NODES[0].id])
for(let i=0;i<WORLD_NODES.length;i++)for(const road of WORLD_ROADS)if(seen.has(road.a)||seen.has(road.b)){seen.add(road.a);seen.add(road.b)}
assert.equal(seen.size,WORLD_NODES.length,'Every authored road node connected')
assert.equal(WORLD_LOCATIONS.filter(l=>l.kind==='event').length,12)
for(const stage of CAMPAIGN_STAGES)assert(WORLD_LOCATIONS.some(l=>l.stageId===stage.id),'Exact campaign portal: '+stage.id)
for(const l of WORLD_LOCATIONS){assert(worldHeight(l.x,l.z)>0,'Accessible location above ocean');const route=navigateWorld({x:-1100,z:650},l,known);assert(route&&Number.isFinite(route.distance));for(const p of route.points)assert(nearestRoad(p.x,p.z).separation<.1,'Navigation never cuts across unmapped terrain')}
assert(campaignUnlocked(getStage('story-leaving'),[]));assert(!campaignUnlocked(getStage('story-into-the-forest'),[]))
assert(!OPEN_WORLD_STAGE.gates.length&&!OPEN_WORLD_STAGE.campaign)
let maxSlope=0
for(const road of WORLD_ROADS)for(let i=1;i<road.points.length;i++){const a=road.points[i-1],b=road.points[i],d=Math.hypot(a.x-b.x,a.z-b.z),slope=Math.abs(worldHeight(a.x,a.z)-worldHeight(b.x,b.z))/d;maxSlope=Math.max(maxSlope,slope);assert(slope<.4,'Drivable road slope');assert.equal(worldSurface(a.x,a.z),nearestRoad(a.x,a.z).road.surface)}
console.log(`${WORLD_ROADS.length} roads; ${(WORLD_ROADS.reduce((sum,r)=>sum+r.length,0)/1000).toFixed(1)} km; max grade ${(maxSlope*100).toFixed(1)}%`)
for(const bad of [{x:Infinity,z:0,heading:0},{x:0,z:2100,heading:NaN},{x:99999,z:99999,heading:0}])assert.deepEqual(safeWorldPose(bad),safeWorldPose())
const corrupt=cleanExploration({discovered:['invalid','home-service'],roads:['bad'],completed:['credits-hack'],destination:'unknown'});assert.deepEqual(corrupt.discovered,['home-service']);assert.equal(corrupt.destination,null);assert(!corrupt.roads.length&&!corrupt.completed.length)
const exploration=new Exploration()
for(const place of WORLD_LOCATIONS)exploration.update(place.x,place.z,0)
for(const id of ['family-memories','six-regions','all-viewpoints'])assert(exploration.completed.has(id),'Persisted exploration challenge '+id)
assert.equal(new Exploration(exploration.snapshot()).discovered.size,WORLD_LOCATIONS.length)
const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)}})
const legacy=loadSave(false);legacy.credits=1234;legacy.stageRecords={'alpine-pass':{bestTime:88,completed:true}};writeSave(legacy);const migrated=loadSave();assert.equal(migrated.credits,1234);assert.equal(migrated.stageRecords['alpine-pass'].bestTime,88);assert(migrated.exploration)
writeSave({...migrated,exploration:exploration.snapshot()});assert.equal(loadSave().exploration!.discovered.length,WORLD_LOCATIONS.length)

const world=new OpenWorld(withEnvironment(OPEN_WORLD_STAGE,{weather:'clear',timeOfDay:'noon'}),true)
let mostTiles=0,slowest=0
for(const region of REGIONS){
 const node=WORLD_NODES.reduce((a,b)=>Math.hypot(a.x-region.x,a.z-region.z)<Math.hypot(b.x-region.x,b.z-region.z)?a:b)
 world.warmup(node.x,node.z)
 for(let i=0;i<60;i++){const before=performance.now();world.update(node.x,worldHeight(node.x,node.z),node.z,1/60,0);slowest=Math.max(slowest,performance.now()-before);mostTiles=Math.max(mostTiles,world.loadedTiles);assert(world.loadedTiles<=49,'Bounded streamed cache')}
 const obstacles=world.query(node.z,node.x)
 assert(!obstacles.some(o=>Math.hypot(node.x-o.x,node.z-o.z)<o.radius+1.1),'Recovery centre clear of solid scenery')
 for(const vehicle of VEHICLES){const car=createState(OPEN_WORLD_STAGE),r=nearestRoad(node.x,node.z);Object.assign(car,{x:r.x,z:r.z,y:r.y,heading:r.heading});car.contacts.fill(r.y);for(let i=0;i<120;i++)stepPhysics(car,{throttle:0,brake:1,steer:0,handbrake:false},OPEN_WORLD_STAGE,vehicle,world.query(car.z,car.x));assert(!needsRecovery(car,OPEN_WORLD_STAGE));assert(Math.abs(car.y-terrainHeight(OPEN_WORLD_STAGE,car.x,car.z))<.2,'Wheel/terrain contact')}
 world.group.traverse(o=>{if(o instanceof THREE.Mesh){for(const n of o.geometry.attributes.position.array)assert(Number.isFinite(n));if(Array.isArray(o.material)&&o.material.length===5){const normal=o.geometry.attributes.normal;for(let i=0;i<normal.count;i++)assert(normal.getY(i)>.5,'Road faces point upward')}}})
 console.log(region.name,'tiles',world.loadedTiles,'nearby obstacles',obstacles.length)
}
const offroad=createState(OPEN_WORLD_STAGE);offroad.x=0;offroad.z=0;offroad.y=worldHeight(0,0);assert(nearestRoad(0,0).separation>100);assert(!needsRecovery(offroad,OPEN_WORLD_STAGE),'Exploration is not restricted to a stage corridor')
world.dispose()
console.log(`Streaming cap ${mostTiles} tiles; slowest observed one-tile update ${slowest.toFixed(1)} ms (CPU smoke check, not device FPS).`)
const engine=readFileSync('lib/rally/engine.ts','utf8'),game=readFileSync('components/rally/rally-game.tsx','utf8')
assert(engine.includes('if(!lan&&!this.stage.openWorld&&crossesGate'))
assert(engine.includes('this.options.lan||this.stage.openWorld?0:4'))
assert(game.includes('returnWorld')&&game.includes('returnStage===displayedStage.id'))
console.log('PASS: connected six-region roads, real navigation, twelve campaign portals/unlocks, safe save migration, discoveries/challenges, all-vehicle terrain contact, streamed cache, upward road geometry and unrestricted off-road driving.')
