export type ScoreTrack='menu'|'garage'|'road'|'intense'|'finale'|'results'
type Playing={source:AudioBufferSourceNode;gain:GainNode;track:ScoreTrack}
/** At most one incoming and one fading-out voice. Tracks fetch/decode only once. */
export class CachedScore {
  private cache=new Map<ScoreTrack,Promise<AudioBuffer>>()
  private current:Playing|null=null
  private outgoing:Playing|null=null
  private requested:ScoreTrack|null=null
  private token=0
  constructor(private context:AudioContext,private output:AudioNode){}
  private load(track:ScoreTrack){
    let promise=this.cache.get(track)
    if(!promise){promise=fetch(`/audio/odyssey/${track}.wav`).then(r=>{if(!r.ok)throw new Error('Soundtrack unavailable');return r.arrayBuffer()}).then(data=>this.context.decodeAudioData(data));this.cache.set(track,promise);promise.catch(()=>this.cache.delete(track))}
    return promise
  }
  private stop(voice:Playing|null){if(!voice)return;voice.source.onended=null;try{voice.source.stop()}catch{}voice.source.disconnect();voice.gain.disconnect()}
  async play(track:ScoreTrack|null){
    if(track===this.requested)return
    this.requested=track;const token=++this.token
    if(!track){this.stop(this.outgoing);this.outgoing=null;this.fadeCurrent();return}
    try{
      const buffer=await this.load(track)
      if(token!==this.token)return
      if(this.current?.track===track)return
      this.stop(this.outgoing);this.outgoing=null;this.fadeCurrent()
      const source=this.context.createBufferSource(),gain=this.context.createGain(),t=this.context.currentTime
      source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(this.output)
      gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.9)
      this.current={source,gain,track};source.start()
    }catch{if(token===this.token)this.requested=null /* Next genuine scene/gesture can retry. */}
  }
  private fadeCurrent(){
    const voice=this.current;if(!voice)return
    this.current=null;this.outgoing=voice;const t=this.context.currentTime
    voice.gain.gain.cancelScheduledValues(t);voice.gain.gain.setValueAtTime(voice.gain.gain.value,t);voice.gain.gain.linearRampToValueAtTime(0,t+.9)
    voice.source.onended=()=>{voice.source.disconnect();voice.gain.disconnect();if(this.outgoing===voice)this.outgoing=null}
    voice.source.stop(t+.95)
  }
}
