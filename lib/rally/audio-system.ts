import { CachedScore, type ScoreTrack } from './cached-score'
import {RegionalAudio,type AmbientRegion} from './regional-audio'
export type AudioScene='opening'|'menu'|'garage'|'race'|'results'|'ending'|'credits'|'off'
export type AudioStatus='locked'|'running'|'suspended'|'unavailable'
type Bus='engine'|'music'|'effects'
type MixerSettings={volume:number;muted?:boolean;musicVolume?:number;engineVolume?:number;effectsVolume?:number}
type Voice={oscillator:OscillatorNode;gain:GainNode;filter:BiquadFilterNode}

const DEFAULTS={volume:35,muted:false,musicVolume:45,engineVolume:85,effectsVolume:75}
const level=(value:number|undefined,fallback:number)=>Number.isFinite(value)?Math.max(0,Math.min(100,value!))/100:fallback/100

/** One gesture-unlocked audio graph shared by the UI and all vehicle voices. */
class OdysseyAudioSystem {
  private audio:AudioContext|null=null
  private master:GainNode|null=null
  private buses:Partial<Record<Bus,GainNode>>={}
  private score:GainNode|null=null
  private settings={...DEFAULTS}
  private scene:AudioScene='off'
  private paused=false
  private visible=true
  private unavailable=false
  private unlocking:Promise<boolean>|null=null
  private listeners=new Set<()=>void>()
  private soundtrack:CachedScore|null=null
  private ambience:RegionalAudio|null=null
  private ambientBus:GainNode|null=null
  private environment:AmbientRegion='valley'
  private raceTrack:ScoreTrack='road'
  private cueVoices:Voice[]=[]
  private cueIndex=0
  private noise:AudioBufferSourceNode|null=null
  private impact:GainNode|null=null
  private impactFilter:BiquadFilterNode|null=null
  private cueTimes=new Map<string,number>()
  private duckUntil=0

  get context(){return this.audio}
  get status():AudioStatus {
    if(this.unavailable)return 'unavailable'
    if(!this.audio)return 'locked'
    return this.audio.state==='running'?'running':'suspended'
  }
  bus(kind:Bus){return this.buses[kind]??null}
  subscribeStatus(listener:()=>void){this.listeners.add(listener);return()=>{this.listeners.delete(listener)}}
  private notify(){for(const listener of this.listeners)listener()}

  configure(settings:MixerSettings){
    this.settings={volume:level(settings.volume,35)*100,muted:!!settings.muted,musicVolume:level(settings.musicVolume,45)*100,engineVolume:level(settings.engineVolume,85)*100,effectsVolume:level(settings.effectsVolume,75)*100}
    this.mix()
  }

  // Call from a real pointer/keyboard gesture. Context resume is never attempted
  // in an animation/update loop or by a network/background callback.
  unlock():Promise<boolean>{
    if(this.unlocking)return this.unlocking
    if(typeof window==='undefined')return Promise.resolve(false)
    try{
      if(!this.audio){
        const Constructor=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
        if(!Constructor){this.unavailable=true;this.notify();return Promise.resolve(false)}
        this.audio=new Constructor({latencyHint:'interactive'})
        this.audio.onstatechange=()=>{if(this.audio?.state==='running'&&this.visible)this.startScheduler();else this.stopScheduler();this.notify()}
        this.createGraph(this.audio)
      }
      const context=this.audio
      this.unlocking=(context.state==='running'?Promise.resolve():context.resume()).then(()=>{
        this.unavailable=false;this.mix();this.startScheduler();this.notify();return context.state==='running'
      }).catch(()=>{this.notify();return false}).finally(()=>{this.unlocking=null})
      return this.unlocking
    }catch{this.unavailable=true;this.notify();return Promise.resolve(false)}
  }

  setScene(scene:AudioScene){
    if(scene===this.scene)return
    this.scene=scene;this.mix()
    void this.ambience?.play(scene==='race'?this.environment:null)
    // Cached tracks switch only on a scene change, with a short crossfade.
    if(scene==='off')this.stopScheduler();else this.startScheduler()
  }
  setPaused(paused:boolean){if(this.paused!==paused){this.paused=paused;this.mix()}}
  setVisible(visible:boolean){
    this.visible=visible
    if(!visible){this.stopScheduler();if(this.audio?.state==='running')void this.audio.suspend().catch(()=>{})}
    // A visible page resumes through the next genuine user gesture only.
    this.notify()
  }

  private smooth(parameter:AudioParam,value:number,time:number,constant=.04){parameter.cancelScheduledValues(time);parameter.setTargetAtTime(value,time,constant)}
  private scoreLevel(){
    if(this.scene==='off')return 0
    const intensity=this.scene==='race'?.22:this.scene==='garage'?.57:this.scene==='opening'?.85:this.scene==='ending'||this.scene==='credits'?.9:.74
    return intensity*(this.paused?.45:1)
  }
  private mix(){
    const c=this.audio;if(!c||!this.master)return
    const t=c.currentTime
    this.smooth(this.master.gain,this.settings.muted?0:this.settings.volume/100,t)
    this.smooth(this.buses.engine!.gain,this.paused?0:this.settings.engineVolume/100,t)
    this.smooth(this.buses.music!.gain,this.settings.musicVolume/100,t)
    this.smooth(this.buses.effects!.gain,this.settings.effectsVolume/100,t)
    if(this.ambientBus)this.smooth(this.ambientBus.gain,this.paused||this.scene!=='race'?0:.65,t,.25)
    if(this.score){this.smooth(this.score.gain,this.scoreLevel()*(t<this.duckUntil?.42:1),t,.25);if(t<this.duckUntil)this.score.gain.setTargetAtTime(this.scoreLevel(),this.duckUntil,.3)}
  }

  private voice(c:AudioContext,bus:AudioNode,type:OscillatorType,cutoff:number):Voice {
    const oscillator=c.createOscillator(),gain=c.createGain(),filter=c.createBiquadFilter()
    oscillator.type=type;gain.gain.value=0;filter.type='lowpass';filter.frequency.value=cutoff
    oscillator.connect(filter);filter.connect(gain);gain.connect(bus);oscillator.start()
    return {oscillator,gain,filter}
  }
  private createGraph(c:AudioContext){
    const master=c.createGain(),limiter=c.createDynamicsCompressor();this.master=master
    master.gain.value=0;limiter.threshold.value=-9;limiter.knee.value=18;limiter.ratio.value=4;limiter.attack.value=.006;limiter.release.value=.18
    master.connect(limiter);limiter.connect(c.destination)
    for(const kind of ['engine','music','effects'] as const){const gain=c.createGain();gain.connect(master);this.buses[kind]=gain}
    const score=c.createGain();score.gain.value=0;score.connect(this.buses.music!);this.score=score
    this.soundtrack=new CachedScore(c,score)
    this.ambientBus=c.createGain();this.ambientBus.connect(this.buses.effects!);this.ambience=new RegionalAudio(c,this.ambientBus)
    void this.ambience.play(this.scene==='race'?this.environment:null)
    for(let i=0;i<6;i++)this.cueVoices.push(this.voice(c,this.buses.effects!,'sine',6000))
    const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0)
    let random=0x4f445953
    for(let i=0;i<data.length;i++){random^=random<<13;random^=random>>>17;random^=random<<5;data[i]=(random>>>0)/2147483648-1}
    const noise=c.createBufferSource();noise.buffer=buffer;noise.loop=true;noise.start();this.noise=noise
    const noiseLane=(output:AudioNode,type:BiquadFilterType,frequency:number)=>{
      const filter=c.createBiquadFilter(),gain=c.createGain();filter.type=type;filter.frequency.value=frequency;gain.gain.value=0;noise.connect(filter);filter.connect(gain);gain.connect(output);return {filter,gain}
    }
    const hit=noiseLane(this.buses.effects!,'lowpass',520);this.impact=hit.gain;this.impactFilter=hit.filter
    this.mix()
  }

  private envelope(gain:GainNode,time:number,amplitude:number,duration:number,attack=.009){
    if(typeof gain.gain.cancelAndHoldAtTime==='function')gain.gain.cancelAndHoldAtTime(time)
    else{gain.gain.cancelScheduledValues(time);gain.gain.setValueAtTime(.00001,time)}
    gain.gain.linearRampToValueAtTime(amplitude,time+attack)
    gain.gain.exponentialRampToValueAtTime(.00001,time+Math.max(attack+.015,duration))
  }
  setRaceContext(order?:number){this.raceTrack=order===11?'finale':order!==undefined&&order>=7?'intense':'road';if(this.scene==='race')this.startScheduler()}
  setEnvironment(region:string,night:boolean){
    const next:AmbientRegion=night?'night':region==='forest'||region==='jungle'?'forest':region==='coast'?'coast':region==='desert'||region==='canyon'?'desert':region==='highlands'||region==='alpine'?'highlands':'valley'
    if(next===this.environment)return;this.environment=next;if(this.scene==='race')void this.ambience?.play(next)
  }
  private startScheduler(){
    if(!this.audio||this.audio.state!=='running'||!this.visible)return
    const track=this.scene==='off'?null:this.scene==='race'?this.raceTrack:this.scene==='garage'?'garage':this.scene==='results'?'results':this.scene==='ending'||this.scene==='credits'?'finale':'menu'
    void this.soundtrack?.play(track)
  }
  private stopScheduler(){if(this.scene==='off')void this.soundtrack?.play(null)}

  cue(name:string){
    const c=this.audio;if(!c||c.state!=='running'||!this.visible||this.settings.muted)return
    const t=c.currentTime,key=name.toLowerCase(),last=this.cueTimes.get(key)??-100
    if(t-last<(key==='hover'?.075:.035))return
    this.cueTimes.set(key,t)
    const tone=(frequency:number,delay:number,duration:number,volume:number,end=frequency)=>{
      const voice=this.cueVoices[this.cueIndex++%this.cueVoices.length],at=t+delay
      voice.oscillator.frequency.cancelScheduledValues(at);voice.oscillator.frequency.setValueAtTime(frequency,at)
      if(end!==frequency)voice.oscillator.frequency.exponentialRampToValueAtTime(end,at+duration)
      this.envelope(voice.gain,at,volume,duration,.004)
    }
    switch(key){
      case 'hover':tone(580,0,.035,.022);break
      case 'select':case 'menu':tone(620,0,.075,.037,790);break
      case 'confirm':tone(660,0,.095,.045);tone(990,.08,.14,.04);break
      case 'transition':tone(360,0,.17,.032,720);break
      case 'countdown':case '3':case '2':case '1':tone(480,0,.15,.065);break
      case 'start':case 'go':tone(960,0,.32,.085);tone(1440,0,.25,.028);break
      case 'checkpoint':tone(659,0,.11,.047);tone(880,.075,.19,.044);break
      case 'finish':case 'results':case 'ending':tone(523,0,.34,.048);tone(659,.11,.36,.048);tone(784,.22,.4,.048);tone(1047,.36,.5,.052);break
      case 'pause':tone(520,0,.13,.04,330);break
      case 'resume':tone(330,0,.13,.04,520);break
      case 'gear':tone(105,0,.055,.028,65);break
      case 'recover':tone(360,0,.18,.038,720);break
      case 'impact':case 'landing':case 'collision':if(this.impact){this.impactFilter!.frequency.setValueAtTime(key==='landing'?280:600,t);this.envelope(this.impact,t,.12,key==='landing'?.18:.27,.004)}break
      default:break
    }
    if(['start','go','checkpoint','finish','results','ending','countdown','3','2','1'].includes(key)){this.duckUntil=Math.max(this.duckUntil,t+(key==='finish'||key==='ending'?1.2:.4));this.mix()}
  }
}

export const audioSystem=new OdysseyAudioSystem()
