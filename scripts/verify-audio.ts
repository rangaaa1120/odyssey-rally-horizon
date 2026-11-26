import assert from 'node:assert/strict'
import {RallyAudio} from '../lib/rally/audio'
import {audioSystem} from '../lib/rally/audio-system'
import {ENGINE_AUDIO_PROFILES,ENGINE_AUDIO_TYPES,engineHarmonics} from '../lib/rally/engine-audio-profiles'

class Param{value=0;setTargetAtTime(value:number){assert(Number.isFinite(value));this.value=value}setValueAtTime(value:number){this.value=value}linearRampToValueAtTime(value:number){this.value=value}exponentialRampToValueAtTime(value:number){assert(value>0);this.value=value}}
let allocated=0,starts=0,stops=0,closes=0,buffers=0
class Node{gain=new Param();frequency=new Param();Q=new Param();type='';loop=false;buffer:unknown;onended:(()=>void)|null=null;stopTime=Infinity;disconnected=false;constructor(){allocated++}connect(_target:unknown){}disconnect(){this.disconnected=true}setPeriodicWave(_wave:unknown){}start(){starts++}stop(at?:number){this.stopTime=at??0;stops++}}
const sources:Node[]=[],c={state:'suspended',currentTime:0,sampleRate:24000,createGain:()=>new Node(),createBiquadFilter:()=>new Node(),createOscillator:()=>{const n=new Node();sources.push(n);return n},createBufferSource:()=>{const n=new Node();sources.push(n);return n},createBuffer:(_channels:number,n:number)=>{buffers++;return {getChannelData:()=>new Float32Array(n)}},createPeriodicWave:(real:Float32Array,imag:Float32Array)=>({real,imag}),close:()=>{closes++}}
const buses={engine:new Node(),effects:new Node(),music:new Node()},cues:string[]=[],unlockCalls={n:0}
Object.defineProperty(audioSystem,'context',{configurable:true,get:()=>c})
audioSystem.bus=((name:keyof typeof buses)=>buses[name]) as any
audioSystem.unlock=async()=>{unlockCalls.n++;c.state='running';return true}
audioSystem.cue=(name:string)=>{cues.push(name)}
const advance=()=>{c.currentTime+=1/60;for(const n of sources)if(n.onended&&n.stopTime<c.currentTime){const ended=n.onended;n.onended=null;ended()}}

async function test(){
  assert.equal(Object.keys(ENGINE_AUDIO_PROFILES).length,16)
  const fingerprints=new Set(Object.values(ENGINE_AUDIO_TYPES).map(p=>{const h=engineHarmonics(p);assert(h.real.every(Number.isFinite)&&h.imag.every(Number.isFinite));return Array.from(h.real).map(v=>v.toFixed(3)).join(',')}));assert.equal(fingerprints.size,6)
  const car=new RallyAudio(100,'first-light','raptor-gt'),base=allocated
  car.update(900,0,0,0,false);assert.equal(allocated,base,'An update must not unlock/create a suspended context')
  await car.unlock();assert.equal(unlockCalls.n,1)
  const count=allocated,voice=(car as any).voice
  for(let i=0;i<1000;i++){advance();car.update(1500+i*3,15,0,0,false,.65,'',0,{gear:2,grounded:true,surface:'gravel',dt:1/60})}
  assert.equal(allocated,count,'Continuous engine/audio updates must reuse existing nodes')
  assert(voice.exhaust.frequency.value>30);assert(voice.exhaustLayer.gain.gain.value>.1)
  advance();car.update(6000,40,.6,0,false,.9,'',0,{surface:'tarmac',gear:2,grounded:true});const tarmac=voice.squealGain.gain.value
  advance();car.update(6000,40,.6,0,false,.9,'',0,{surface:'mud',gear:2,grounded:true});assert(voice.squealGain.gain.value<tarmac);assert.equal(voice.tire.filter.frequency.value,430)
  advance();car.update(6000,40,.6,.8,false,.9,'',0,{gear:2,grounded:true});const hit=allocated
  for(let i=0;i<30;i++){advance();car.update(6000,40,.6,.8,false,.9,'',0,{gear:2,grounded:true})}assert.equal(allocated,hit,'Constant collision state must not retrigger impact sound')
  for(let i=0;i<60;i++){advance();car.update(4000,25,.4,0,false,.9,'',0,{gear:2,grounded:false,dt:1/60})}
  const flying=allocated;advance();car.update(4000,25,.4,0,false,.9,'',0,{gear:2,grounded:true});assert(allocated>flying,'Landing fires a bounded impact event')
  const landed=allocated;for(let i=0;i<30;i++){advance();car.update(4000,25,.4,0,false,.9,'',0,{gear:2,grounded:true})}assert.equal(allocated,landed)
  car.resetStartup();for(const phase of ['3','3','2','2','1','1','GO','GO']){advance();car.update(1500,0,0,0,false,.2,phase)}assert.deepEqual(cues,['countdown','countdown','countdown','start'])
  car.update(6000,30,.5,0,true,1,'',0,{gain:1});assert.equal(voice.engineOut.gain.value,0,'Mute must apply even in the same audio clock quantum');assert.equal(voice.effectsOut.gain.value,0)
  const remote=new RallyAudio(100,'','kairo-gt',true);advance();remote.update(5000,30,.5,.8,false,.8,'',0,{gear:3,gain:.2});const rv=(remote as any).voice,remoteCount=allocated
  assert.equal(rv.effectsOut,null);assert.equal(rv.engineOut.gain.value,.2)
  for(let i=0;i<120;i++){advance();remote.update(5000,30,.5,.8,false,i%2?1:0,'GO',0,{gear:i%2?2:3,gain:.1,grounded:i%2===0})}assert.equal(allocated,remoteCount);assert.equal(cues.length,4)
  assert.equal(buffers,1,'All vehicle voices share the context noise buffer')
  car.dispose();remote.dispose();assert.equal(closes,0,'Vehicle disposal must never close the shared mixer')
  assert(stops>=starts);const afterDispose=allocated;await car.unlock();car.update(4000,20,.5,.5,false,1);assert.equal(allocated,afterDispose)
  console.log('PASS: 16 mappings / 6 unique engine families; RPM/load response; steady-state node reuse; surface/landing/impact/phase event behavior; remote attenuation; shared-buffer/context lifecycle.')
}
void test()
