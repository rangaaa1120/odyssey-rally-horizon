export type AmbientRegion='forest'|'coast'|'highlands'|'desert'|'valley'|'night'
type Voice={source:AudioBufferSourceNode;gain:GainNode}
/** Two crossfading voices, three decoded loops maximum; no graph creation per frame. */
export class RegionalAudio {
 private cache=new Map<AmbientRegion,AudioBuffer>()
 private loading=new Map<AmbientRegion,Promise<AudioBuffer>>()
 private current:Voice|null=null
 private outgoing:Voice|null=null
 private requested:AmbientRegion|null=null
 private token=0
 private disposed=false
 constructor(private context:AudioContext,private output:AudioNode){}
 private async load(region:AmbientRegion){
  const cached=this.cache.get(region);if(cached){this.cache.delete(region);this.cache.set(region,cached);return cached}
  let job=this.loading.get(region)
  if(!job){job=fetch(`/audio/ambience/${region}.wav`).then(r=>{if(!r.ok)throw new Error('Ambient clip unavailable');return r.arrayBuffer()}).then(b=>this.context.decodeAudioData(b));this.loading.set(region,job)}
  try{const buffer=await job;if(!this.disposed){this.cache.set(region,buffer);while(this.cache.size>3)this.cache.delete(this.cache.keys().next().value!)}return buffer}finally{this.loading.delete(region)}
 }
 private stop(voice:Voice|null){if(!voice)return;voice.source.onended=null;try{voice.source.stop()}catch{}voice.source.disconnect();voice.gain.disconnect()}
 async play(region:AmbientRegion|null){
  if(this.disposed||region===this.requested)return
  this.requested=region;const token=++this.token
  try{
   const buffer=region?await this.load(region):null;if(this.disposed||token!==this.token)return
   this.stop(this.outgoing);this.outgoing=this.current;this.current=null
   const t=this.context.currentTime,out=this.outgoing
   if(out){out.gain.gain.cancelScheduledValues(t);out.gain.gain.setValueAtTime(out.gain.gain.value,t);out.gain.gain.linearRampToValueAtTime(0,t+1.4);out.source.onended=()=>{out.source.disconnect();out.gain.disconnect();if(this.outgoing===out)this.outgoing=null};out.source.stop(t+1.45)}
   if(buffer){const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(this.output);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+1.4);source.start();this.current={source,gain}}
  }catch{if(token===this.token)this.requested=null}
 }
 dispose(){this.disposed=true;this.token++;this.stop(this.current);this.stop(this.outgoing);this.cache.clear();this.loading.clear()}
}
