// Isolated renderer integration fixture. It never touches the player's save/profile.
import * as THREE from 'three'
import {RallyEngine,type Telemetry} from '../lib/rally/engine'
import {defaultSettings} from '../lib/rally/save'
import {OPEN_WORLD_STAGE,WORLD_LOCATIONS} from '../lib/rally/open-world-data'
import {STAGES,withEnvironment} from '../lib/rally/stages'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {VEHICLES} from '../lib/rally/vehicles'
import {roadsideLibrary} from '../lib/rally/roadside-assets'
import {worldSurfaces,textureResolution} from '../lib/rally/surface-materials'
declare global{interface Window{contentCheck:()=>Promise<unknown>}}
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const assert=(ok:unknown,message:string)=>{if(!ok)throw new Error(message)}
const host=document.getElementById('stage') as HTMLDivElement
async function capture(name:string,blob:Blob){const data=await blob.arrayBuffer();await fetch('/capture/'+name,{method:'POST',body:data})}
async function engineImage(engine:RallyEngine){const e=engine as any;e.renderer.render(e.scene,e.camera);return new Promise<Blob>(resolve=>e.renderer.domElement.toBlob((b:Blob)=>resolve(b)))}
window.contentCheck=async()=>{
 const observations:unknown[]=[]
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(960,600);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;host.appendChild(renderer.domElement)
 const scene=new THREE.Scene();scene.background=new THREE.Color('#aebdc0');scene.add(new THREE.HemisphereLight('#f2eeee','#485044',2));const light=new THREE.DirectionalLight('#ffe9d0',3);light.position.set(-8,12,7);scene.add(light)
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#727b6b',roughness:.9}));floor.rotation.x=-Math.PI/2;floor.position.y=-.04;scene.add(floor)
 const camera=new THREE.PerspectiveCamera(45,960/600,.1,200);camera.position.set(-7,4,-8);camera.lookAt(0,1,0)
 for(const vehicle of VEHICLES){const model=buildCar(vehicle,'#c95137');scene.add(model.car);await sleep(120);renderer.render(scene,camera);assert(renderer.info.render.triangles>1000,'Vehicle drew real geometry');if(vehicle===VEHICLES[0]){await sleep(1200);renderer.render(scene,camera);await capture('vehicle.png',await new Promise<Blob>(r=>renderer.domElement.toBlob(b=>r(b!))))}scene.remove(model.car);disposeObject(model.car)}
 const surfaces=worldSurfaces(false,'high'),library=roadsideLibrary(surfaces)
 for(const [index,kind] of (['garage','cabin','beacon','ruin','log-stack','fallen-pine','overlook'] as const).entries()){
  const prop=library.template(kind);scene.add(prop);camera.position.set(-18,11,-20);camera.lookAt(0,kind==='beacon'?5:2,0);await sleep(index===0?1800:100);renderer.render(scene,camera);await capture(kind+'.png',await new Promise<Blob>(r=>renderer.domElement.toBlob(b=>r(b!))));scene.remove(prop)
 }
 const loaded=new Set<string>();for(const m of library.materials)for(const v of Object.values(m))if(v instanceof THREE.Texture){assert(v.userData.asset,'Bundled prop map loaded');loaded.add(v.userData.asset)}
 for(const g of library.templates.values())disposeObject(g);for(const m of [...library.materials,...surfaces.roads])m.dispose();disposeObject(scene);renderer.dispose();renderer.domElement.remove()
 for(const cameraMode of ['close','cockpit'] as const){
  let latest:Telemetry|undefined
  const engine=new RallyEngine(host,{...defaultSettings,quality:'medium',weather:'clear',timeOfDay:'noon',camera:cameraMode,muted:true},t=>latest=t,()=>{},()=>{},{stage:OPEN_WORLD_STAGE})
  await sleep(1600);engine.setInput('KeyW',true,'check');await sleep(1700);engine.setInput('KeyW',false,'check');engine.setInput('KeyA',true,'check');await sleep(150);engine.setInput('KeyA',false,'check');await sleep(180)
  assert(latest&&latest.speed>1,'Free Roam accelerates in '+cameraMode);assert((engine as any).input.steer===0,'Immediate release to neutral')
  await capture('world-'+cameraMode+'.png',await engineImage(engine));observations.push({camera:cameraMode,speed:latest?.speed,fps:latest?.fps,calls:latest?.drawCalls,triangles:latest?.triangles,textures:(engine as any).renderer.info.memory.textures})
  const materials=new Set<THREE.Material>();(engine as any).scene.traverse((o:THREE.Object3D)=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)})
  for(const m of materials)for(const v of Object.values(m))if(v instanceof THREE.Texture&&v.userData.asset){loaded.add(v.userData.asset);const parts=v.userData.asset.split('/').pop().split('-');assert(v.image.width===textureResolution(parts[0],parts[1]),'Correct texture tier loaded')}
  engine.dispose();await sleep(150)
 }
 for(const [quality,weather,timeOfDay] of [['low','dust','sunset'],['high','rain','night']] as const){
  const engine=new RallyEngine(host,{...defaultSettings,quality,weather,timeOfDay,muted:true},()=>{},()=>{},()=>{},{stage:STAGES[0]});engine.ignite();await sleep(1200);await capture(`${quality}-${weather}.png`,await engineImage(engine));engine.dispose()
 }
 // Real browser decoders must accept every bundled image and ambient clip.
 const manifest=await fetch('/content-manifest.json').then(r=>r.json());const audio=new AudioContext()
 for(const a of manifest.audio){const response=await fetch(a.url);assert(response.ok,'Ambient asset HTTP status');const buffer=await audio.decodeAudioData(await response.arrayBuffer());assert(buffer.duration===20&&buffer.numberOfChannels===1,'Ambient audio decodes');}
 await audio.close()
 for(const m of manifest.materials){const response=await fetch(m.url);assert(response.ok,'Material HTTP status');const bitmap=await createImageBitmap(await response.blob());assert(bitmap.width===m.width&&bitmap.height===m.height,'Material dimensions');bitmap.close()}
 return {observations,loaded:[...loaded],vehicleCount:VEHICLES.length,worldLocations:WORLD_LOCATIONS.length,decodedMaterials:manifest.materials.length,decodedAudio:manifest.audio.length,limitations:'Desktop offscreen integration fixture; not Android device FPS or manual UI QA.'}
}
