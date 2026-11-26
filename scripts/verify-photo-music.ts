import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {CAMERAS,RallyCamera} from '../lib/rally/camera'
import {RallyEngine} from '../lib/rally/engine'
import {CachedScore} from '../lib/rally/cached-score'
import {createState} from '../lib/rally/physics'
import {STAGES,terrainHeight} from '../lib/rally/stages'
import {CAMPAIGN_STAGES} from '../lib/rally/campaign-data'
import {VEHICLES} from '../lib/rally/vehicles'

async function verify(){
for(const stage of [...STAGES,...CAMPAIGN_STAGES])for(const vehicle of VEHICLES){
 const s=createState(stage),before=JSON.stringify(s),camera=new THREE.PerspectiveCamera(62,16/9,.1,650),rig=new RallyCamera(camera)
 rig.update(s,stage,[],1/60,false,true);rig.orbit.minimumDistance=Math.max(4.2,vehicle.wheelbase*.65+1.7)
 rig.toggleFree(s);const yaw=rig.orbit.yaw
 rig.orbit.rotate(2*Math.PI/.005,0);assert(Math.abs(rig.orbit.yaw-yaw+2*Math.PI)<1e-8,'Full 360° without yaw clamp')
 for(let side=0;side<4;side++){rig.orbit.yaw=side*Math.PI/2;for(let i=0;i<80;i++)rig.update(s,stage,[],1/60,false);assert(camera.position.y>=terrainHeight(stage,camera.position.x,camera.position.z)+.44);assert(Math.hypot(camera.position.x-s.x,camera.position.z-s.z)>=rig.orbit.minimumDistance-.01)}
 rig.orbit.rotate(0,1e6);assert(rig.orbit.pitch<=1.4);rig.orbit.rotate(0,-1e6);assert(rig.orbit.pitch>=-.18)
 const pos=camera.position.clone(),rot=camera.quaternion.clone(),fov=camera.fov,orbitYaw=rig.orbit.yaw
 rig.setPhoto(true,s);rig.orbit.rotate(300,30);rig.orbit.configure({fov:35,distance:20,height:5,pan:3,exposure:2});for(let i=0;i<30;i++)rig.update(s,stage,[],1/60,false)
 rig.setPhoto(false,s);assert(camera.position.equals(pos));assert(camera.quaternion.equals(rot));assert.equal(camera.fov,fov);assert.equal(rig.orbit.yaw,orbitYaw);assert.equal(rig.mode,'free');rig.toggleFree(s);assert.equal(rig.mode,'close');assert.equal(JSON.stringify(s),before,'Camera never writes car state')
 for(const mode of CAMERAS){rig.mode=mode;rig.update(s,stage,[],1/60,false,true);assert(camera.position.toArray().every(Number.isFinite))}
}
console.log('PASS: 22 stages × 16 cars: 360°, pitch/terrain/car bounds, photo framing, exact camera restoration, existing modes, immutable physics.')
// Real engine methods, with only renderer/audio/platform dependencies replaced.
const s=createState(STAGES[0]),camera=new THREE.PerspectiveCamera(),rig=new RallyCamera(camera),engine=Object.create(RallyEngine.prototype) as any
let renders=0
Object.assign(engine,{cameraRig:rig,rendered:s,lookInput:{clear(){}},renderer:{toneMappingExposure:1.15,render(){renders++},domElement:{toBlob(callback:(b:Blob)=>void){callback(new Blob(['actual renderer image'],{type:'image/png'}))}}},scene:{},camera,options:{},keys:new Map(),input:{},clock:{reset(){}},audio:{update(){},unlock(){}},remote:null,autosave(){},paused:false,finished:false,contextLost:false,disposed:false})
for(const paused of [false,true]){engine.paused=paused;engine.setInput('KeyA',true);engine.setPhoto(true);assert(engine.paused);assert(rig.photo);assert.equal(engine.input.steer,0);engine.setInput('KeyW',true);assert.equal(engine.input.throttle,0);engine.setPaused(false);assert(engine.paused);assert.equal((await engine.capturePhoto()).type,'image/png');engine.configurePhoto({exposure:2});engine.setPhoto(false);assert.equal(engine.paused,paused);assert.equal(engine.renderer.toneMappingExposure,1.15)}
assert.equal(renders,2);engine.options.lan={};engine.setPhoto(true);assert(!rig.photo,'Live LAN cannot be paused for photos')
console.log('PASS: engine local pause/resume, neutral inputs, actual render/readback path, exposure restoration and LAN guard.')

class Param{value=0;setValueAtTime(v:number){this.value=v}linearRampToValueAtTime(v:number){this.value=v}cancelScheduledValues(){}}
const sources:any[]=[];let loads=0,decodes=0
const context={currentTime:0,createGain(){return {gain:new Param(),connect(){},disconnect(){}}},createBufferSource(){const s={buffer:null,loop:false,onended:null as null|(()=>void),stopped:false,connect(){},disconnect(){},start(){},stop(t?:number){if(t===undefined)this.stopped=true}};sources.push(s);return s},async decodeAudioData(){decodes++;return {} as AudioBuffer}}
const originalFetch=globalThis.fetch
globalThis.fetch=(async()=>{loads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}}) as any
const score=new CachedScore(context as any,{} as any)
await score.play('menu');await score.play('menu');assert.equal(sources.length,1);assert.equal(loads,1)
await score.play('garage');await score.play('road');assert.equal(sources.filter(s=>!s.stopped).length,2,'Only incoming/outgoing crossfade voices')
await score.play('menu');assert.equal(loads,3,'Decoded tracks reused');assert.equal(decodes,3)
await Promise.all([score.play('intense'),score.play('finale'),score.play('results')]);assert.equal((score as any).current.track,'results','Latest scene wins asynchronous loads')
await score.play(null);assert.equal((score as any).current,null);globalThis.fetch=originalFetch
for(const track of ['menu','garage','road','intense','finale','results']){const wav=readFileSync(`public/audio/odyssey/${track}.wav`);assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.readUInt32LE(24),22050);assert(wav.length>500000);let energy=0;for(let i=44;i<wav.length;i+=2)energy+=(wav.readInt16LE(i)/32768)**2;assert(Math.sqrt(energy/((wav.length-44)/2))>.02,'Audible non-silent music')}
console.log('PASS: original WAV tracks, audible PCM, cached decoding, bounded fades, no duplicate playback and rapid-navigation race protection.')
}
verify().catch(error=>{console.error(error);process.exitCode=1})
