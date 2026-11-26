import assert from 'node:assert/strict'
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import * as THREE from 'three'
import {roadsideLibrary,type RoadsideAsset} from '../lib/rally/roadside-assets'
import {worldSurfaces,textureResolution,type SurfaceKind,type TextureQuality} from '../lib/rally/surface-materials'
import {OpenWorld} from '../lib/rally/open-world'
import {WORLD_LOCATIONS,WORLD_ROADS,OPEN_WORLD_STAGE,nearestRoad,worldHeight,cleanExploration} from '../lib/rally/open-world-data'
import {RegionalAudio} from '../lib/rally/regional-audio'
import {disposeObject} from '../lib/rally/car-model'

async function main(){
 const manifest=JSON.parse(readFileSync('public/content-manifest.json','utf8')),files=new Set<string>(),hashes=new Set<string>();let bytes=0,high=0,medium=0,low=0
 for(const item of [...manifest.materials,...manifest.audio]){
  const data=readFileSync('public'+item.url),hash=createHash('sha256').update(data).digest('hex');assert.equal(hash,item.sha256);assert(!hashes.has(hash),'No duplicate asset payloads');hashes.add(hash);files.add(item.url);bytes+=data.length
  if(item.map){const {width,height}=await sharp(data).metadata();assert.equal(width,item.width);assert.equal(height,item.height);assert.equal(width,textureResolution(item.kind as SurfaceKind,item.tier as TextureQuality));const decoded=await sharp(data).raw().toBuffer();assert(decoded.some(v=>v!==decoded[0]),'Actual material detail');const memory=width!*height!*4*4/3;if(item.tier==='high')high+=memory;else if(item.tier==='medium')medium+=memory;else low+=memory}
  else{assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.readUInt32LE(24),22050);assert.equal(data.readUInt16LE(22),1);let rms=0;for(let i=44;i<data.length;i+=2)rms+=(data.readInt16LE(i)/32768)**2;assert(Math.sqrt(rms/((data.length-44)/2))>.002,'Audible PCM, not filler')}
 }
 assert.equal(readdirSync('public/materials/odyssey').length,manifest.materials.length,'No orphan material files')
 const surfaces=worldSurfaces(false),library=roadsideLibrary(surfaces),props:Record<string,{triangles:number;meshes:number}>={}
 for(const kind of ['fallen-pine','log-stack','fence','power-pole','cabin','garage','ruin','beacon','overlook','rally-shelter'] as RoadsideAsset[]){
  const object=library.template(kind);let triangles=0,meshes=0
  object.traverse(o=>{if(o instanceof THREE.Mesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;for(const value of o.geometry.attributes.position.array)assert(Number.isFinite(value));assert(o.geometry.attributes.normal,'Lit geometry has normals')}})
  assert(triangles<4000&&meshes<=12,'Bounded prop geometry');assert(object.userData.colliders.length);props[kind]={triangles,meshes};disposeObject(object)
 }
 const world=new OpenWorld(OPEN_WORLD_STAGE,false),missing:string[]=[]
 for(const location of WORLD_LOCATIONS){
  world.warmup(location.x,location.z);let found=false;world.group.traverse(o=>{if(o.userData.location===location.id)found=true});if(!found)missing.push(location.id)
  const road=nearestRoad(location.x,location.z),obstacles=world.query(road.z,road.x);assert(!obstacles.some(o=>Math.hypot(o.x-road.x,o.z-road.z)<o.radius+1.1),'Destination driving approach remains clear')
 }
 world.dispose();assert.deepEqual(missing,[],'Every destination has a real placed landmark, not just a board')
 const old=cleanExploration({roads:['road-0','road-36'],discovered:['home-service','coast-view'],completed:['all-viewpoints']});assert.equal(old.roads.length,2);assert(old.completed.includes('all-viewpoints'),'Old challenge rewards preserved')
 // Bounded regional voice/cache tests including rapid asynchronous region changes.
 class Param{value=0;setValueAtTime(n:number){this.value=n}linearRampToValueAtTime(n:number){this.value=n}cancelScheduledValues(){}}
 const voices:any[]=[];let loads=0
 const context={currentTime:1,createGain:()=>({gain:new Param(),connect(){},disconnect(){}}),createBufferSource:()=>{const s={buffer:null,loop:false,onended:null,stopped:false,connect(){},disconnect(){},start(){},stop(){this.stopped=true}};voices.push(s);return s},decodeAudioData:async()=>({duration:20})}
 const originalFetch=globalThis.fetch;globalThis.fetch=(async()=>{loads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(2)}}) as any
 try{const ambient=new RegionalAudio(context as any,{} as AudioNode);await ambient.play('forest');await ambient.play('forest');assert.equal(loads,1);await ambient.play('coast');await ambient.play('highlands');await ambient.play('desert');assert((ambient as any).cache.size<=3);await Promise.all([ambient.play('valley'),ambient.play('night'),ambient.play('forest')]);assert.equal((ambient as any).requested,'forest');assert(voices.filter(v=>!v.stopped).length<=1);ambient.dispose();assert(voices.every(v=>v.stopped));}finally{globalThis.fetch=originalFetch}
 mkdirSync('content-checks',{recursive:true});const result={materialMaps:manifest.materials.length,ambientLoops:manifest.audio.length,assetBytes:bytes,upperBoundMaterialMemoryMiB:{high:high/1048576,medium:medium/1048576,low:low/1048576},props,roads:WORLD_ROADS.length,roadKm:WORLD_ROADS.reduce((sum,r)=>sum+r.length,0)/1000,landmarks:WORLD_LOCATIONS.length,allLandmarksPlaced:missing.length===0};writeFileSync('content-checks/content-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));console.log('PASS: real original assets, hashes, decoder dimensions, no unused variants/duplicates, coherent bounded props, every landmark placed, clear approaches, save continuity and bounded ambient voices.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
