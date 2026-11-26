import { audioSystem } from './audio-system'
import { engineAudioProfile, engineHarmonics, type EngineAudioProfile } from './engine-audio-profiles'

export type DrivingAudioDetails={gear?:number;surface?:string;grounded?:boolean;rain?:boolean;dt?:number;gain?:number}
const limit=(value:number,low:number,high:number)=>Math.max(low,Math.min(high,Number.isFinite(value)?value:low))
const smooth=(param:AudioParam,value:number,time:number,seconds=.035)=>param.setTargetAtTime(value,time,seconds)
const noiseBuffers=new WeakMap<AudioContext,AudioBuffer>()
const waves=new WeakMap<AudioContext,Map<EngineAudioProfile,PeriodicWave>>()
function noiseBuffer(context:AudioContext){
  let buffer=noiseBuffers.get(context)
  if(!buffer){
    buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate)
    const samples=buffer.getChannelData(0);let seed=13013,low=0
    for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const white=(seed>>>0)/2147483648-1;low=low*.94+white*.06;samples[i]=white*.7+low*.8}
    noiseBuffers.set(context,buffer)
  }
  return buffer
}
function exhaustWave(context:AudioContext,profile:EngineAudioProfile){
  let cache=waves.get(context);if(!cache){cache=new Map();waves.set(context,cache)}
  let wave=cache.get(profile);if(!wave){const h=engineHarmonics(profile);wave=context.createPeriodicWave(h.real,h.imag);cache.set(profile,wave)}
  return wave
}
type Layer={filter:BiquadFilterNode;gain:GainNode}
type Voice={
  context:AudioContext;engineOut:GainNode;effectsOut:GainNode|null
  exhaust:OscillatorNode;intake:OscillatorNode;rumble:OscillatorNode;turbo:OscillatorNode
  exhaustLayer:Layer;intakeLayer:Layer;rumbleGain:GainNode;turboGain:GainNode;mechanical:Layer
  tire:Layer|null;squeal:OscillatorNode|null;squealGain:GainNode|null;wind:Layer|null;rain:Layer|null
  nodes:AudioNode[];sources:(OscillatorNode|AudioBufferSourceNode)[]
}

/** Reusable synthesized vehicle voice. Music, master settings and context lifetime
 * belong to audioSystem, so transitions and remote cars never create extra contexts. */
export class RallyAudio {
  private readonly profile:EngineAudioProfile
  private voice:Voice|null=null
  private disposed=false
  private phase=''
  private lastLoad=0
  private lastGear:number|undefined
  private lastImpact=0
  private lastGrounded=true
  private airborne=0
  private lastEvent=-10
  private lastImpactEvent=-10
  private lastTime=0
  private lastToneUpdate=-1
  private boost=0
  private transients=new Set<{source:OscillatorNode|AudioBufferSourceNode;gain:GainNode;filter:BiquadFilterNode|null}>()
  constructor(private volume:number,_theme='first-light',vehicleId='spec-01',private remote=false){this.profile=engineAudioProfile(vehicleId)}
  async unlock(){
    if(this.disposed)return
    await audioSystem.unlock()
    if(!this.disposed)this.ensureVoice()
  }
  resetStartup(){this.phase='';this.lastGear=undefined;this.lastLoad=0;this.lastImpact=0;this.airborne=0;this.boost=0;this.lastGrounded=true}
  private ensureVoice(){
    const c=audioSystem.context
    if(this.disposed||this.voice||!c||c.state!=='running')return
    const engineBus=audioSystem.bus('engine'),effectsBus=audioSystem.bus('effects');if(!engineBus)return
    const nodes:AudioNode[]=[],sources:(OscillatorNode|AudioBufferSourceNode)[]=[]
    const own=<T extends AudioNode>(node:T)=>{nodes.push(node);return node}
    const gain=(target:AudioNode,value=0)=>{const node=own(c.createGain());node.gain.value=value;node.connect(target);return node}
    const engineOut=gain(engineBus),effectsOut=!this.remote&&effectsBus?gain(effectsBus):null
    const layer=(target:AudioNode,type:BiquadFilterType,hz:number,q=.6):Layer=>{
      const g=gain(target),filter=own(c.createBiquadFilter());filter.type=type;filter.frequency.value=hz;filter.Q.value=q;filter.connect(g);return {filter,gain:g}
    }
    const oscillator=(target:AudioNode,type:OscillatorType,hz:number)=>{
      const node=own(c.createOscillator());node.type=type;node.frequency.value=hz;node.connect(target);sources.push(node);return node
    }
    const exhaustLayer=layer(engineOut,'lowpass',900),intakeLayer=layer(engineOut,'bandpass',1300,.65)
    const exhaust=oscillator(exhaustLayer.filter,'sine',8);exhaust.setPeriodicWave(exhaustWave(c,this.profile))
    const intake=oscillator(intakeLayer.filter,this.profile.family==='rotary'?'sawtooth':'triangle',40)
    const rumbleGain=gain(engineOut),rumble=oscillator(rumbleGain,'sine',32)
    const turboGain=gain(engineOut),turbo=oscillator(turboGain,'sine',1400)
    const noise=own(c.createBufferSource());noise.buffer=noiseBuffer(c);noise.loop=true;sources.push(noise)
    const mechanical=layer(engineOut,'bandpass',950,.7);noise.connect(mechanical.filter)
    const tire=effectsOut?layer(effectsOut,'lowpass',850):null,wind=effectsOut?layer(effectsOut,'lowpass',450):null,rain=effectsOut?layer(effectsOut,'highpass',2100,.45):null
    if(tire)noise.connect(tire.filter);if(wind)noise.connect(wind.filter);if(rain)noise.connect(rain.filter)
    const squealGain=effectsOut?gain(effectsOut):null,squeal=squealGain?oscillator(squealGain,'triangle',640):null
    this.voice={context:c,engineOut,effectsOut,exhaust,intake,rumble,turbo,exhaustLayer,intakeLayer,rumbleGain,turboGain,mechanical,tire,wind,rain,squeal,squealGain,nodes,sources}
    for(const source of sources)source.start()
  }
  update(rpm:number,speed:number,slip:number,impact:number,muted:boolean,load=0,phase='',revMatch=0,details?:DrivingAudioDetails){
    this.ensureVoice()
    const v=this.voice;if(!v||v.context.state!=='running')return
    const t=v.context.currentTime,dt=limit(details?.dt??(t-this.lastTime),.001,.1);this.lastTime=t
    rpm=limit(rpm,0,11000);load=limit(load,0,1);speed=Math.abs(limit(speed,-150,150));slip=limit(Math.abs(slip),0,3);impact=limit(impact,0,1)
    const grounded=details?.grounded!==false,crank=phase==='CRANK',silent=phase==='ENGINE OFF'||phase==='IGNITION'||rpm<30
    const audible=!muted&&!silent,attenuation=limit(details?.gain??1,0,1)*limit(this.volume/100,0,1)
    const p=this.profile,norm=limit(rpm/8000,0,1),runningLoad=limit(load+revMatch*.7,0,1)
    this.boost+=(p.turbo*load*limit((rpm-1700)/4200,0,1)-this.boost)*(1-Math.exp(-dt*3.8))
    if(!this.remote){
      if(!muted&&phase!==this.phase){
        if(phase==='IGNITION')this.transient(780,.028,.055)
        else if(phase==='CATCH')this.transient(65,.1,.19)
        else if(phase==='3'||phase==='2'||phase==='1')audioSystem.cue('countdown')
        else if(phase==='GO')audioSystem.cue('start')
        else if(phase==='ENGINE OFF'&&this.phase)this.transient(42,.025,.2)
      }
      const shifting=details?.gear!==undefined&&this.lastGear!==undefined&&details.gear!==this.lastGear&&details.gear>0&&this.lastGear>0
      const lifting=this.lastLoad>.58&&load<.25
      if(audible&&(shifting||lifting)&&t-this.lastEvent>.24){
        this.lastEvent=t
        if(shifting)this.transient(140,.045,.075)
        if(p.turbo&&this.boost>.12)this.transient(2200+this.boost*900,.052*Math.min(1,this.boost),.2,true)
        else if(p.pops&&rpm>3300&&lifting)this.transient(82,.043,.085,true)
      }
      const impactRise=Math.max(0,impact-this.lastImpact)
      if(!grounded)this.airborne+=dt
      if(!muted&&t-this.lastImpactEvent>.16){
        if(impactRise>.08){this.transient(130,.045+impactRise*.15,.13,true);this.lastImpactEvent=t}
        else if(grounded&&!this.lastGrounded&&this.airborne>.15){this.transient(82,Math.min(.14,.03+this.airborne*.06),.17,true);this.lastImpactEvent=t}
      }
      if(grounded)this.airborne=0
    }
    this.phase=phase;this.lastLoad=load;this.lastGear=details?.gear;this.lastImpact=impact;this.lastGrounded=grounded
    // Pause/remote silencing can be the last update of this frame or this stage.
    // Never drop it behind the tone-update limiter, even in the same clock quantum.
    smooth(v.engineOut.gain,muted?0:attenuation,t,.025)
    if(v.effectsOut)smooth(v.effectsOut.gain,muted?0:attenuation,t,.025)
    // Audio-rate oscillators interpolate targets; avoid duplicate commands from
    // multiple physics steps/render calls that share the same audio clock quantum.
    if(t-this.lastToneUpdate<1/90)return
    this.lastToneUpdate=t
    const overrun=(1-runningLoad)*limit((speed-5)/18,0,1)*norm
    const cycle=crank?4.5+Math.sin(t*21)*.65:Math.max(5,rpm/120)*p.tone
    smooth(v.exhaust.frequency,cycle,t,.027)
    smooth(v.intake.frequency,Math.max(22,rpm/60*p.intakeOrder*p.tone),t,.029)
    smooth(v.rumble.frequency,limit(rpm/120,23,95),t,.06)
    const idleFlutter=1+Math.sin(t*17)*p.flutter*(1-norm)*.32
    smooth(v.exhaustLayer.gain.gain,audible?(crank?.055:(.105+runningLoad*.105+norm*.026+overrun*.028)*idleFlutter):0,t,.04)
    smooth(v.exhaustLayer.filter.frequency,crank?260:390+p.brightness*(350+norm*1600+runningLoad*800-overrun*650),t,.055)
    smooth(v.intakeLayer.filter.frequency,650+norm*2400+runningLoad*550,t,.07)
    smooth(v.intakeLayer.gain.gain,audible&&!crank?(.012+runningLoad*.038+norm*.02)*p.intake:0,t,.06)
    smooth(v.rumbleGain.gain,audible?(.014+runningLoad*.017)*(1-norm*.5)*p.rumble:0,t,.065)
    smooth(v.mechanical.gain.gain,audible?(crank?.024:.005+runningLoad*.009+norm*.01):0,t,.055)
    smooth(v.mechanical.filter.frequency,p.family==='heavy'?650+norm*800:950+norm*1500,t,.08)
    smooth(v.turbo.frequency,1100+this.boost*2300+norm*800,t,.13)
    smooth(v.turboGain.gain,audible?Math.min(.018,this.boost*.014):0,t,.1)
    if(v.tire&&v.wind&&v.rain&&v.squeal&&v.squealGain){
      const surface=details?.surface??'gravel',tarmac=surface==='tarmac',mud=surface==='mud',sand=surface==='sand'
      const rolling=grounded?limit(speed/28,0,1):0,slide=grounded?limit((slip-.06)*1.9,0,1):0
      smooth(v.tire.filter.frequency,mud?430:(tarmac?1050:sand?700:1550)+rolling*(tarmac?200:600)+slide*160,t,.12)
      smooth(v.tire.gain.gain,rolling*(tarmac?.014:mud?.048:sand?.043:.053)+slide*(tarmac?.014:.035),t,.055)
      smooth(v.squeal.frequency,520+slide*520+Math.sin(t*13)*17,t,.045)
      smooth(v.squealGain.gain,tarmac?slide*rolling*.055:slide*rolling*.006,t,.055)
      smooth(v.wind.filter.frequency,250+speed*15,t,.14)
      smooth(v.wind.gain.gain,limit(speed/55,0,1)**2*.058,t,.15)
      smooth(v.rain.gain.gain,details?.rain?.023:0,t,.3)
    }
  }
  // Short, bounded events reuse the shared noise buffer, and disconnect on end.
  private transient(frequency:number,level:number,duration:number,noise=false){
    const v=this.voice;if(!v?.effectsOut||this.remote||this.transients.size>=5)return
    const c=v.context,t=c.currentTime,source=noise?c.createBufferSource():c.createOscillator(),gain=c.createGain()
    const filter=noise?c.createBiquadFilter():null
    if(noise){const bufferSource=source as AudioBufferSourceNode;bufferSource.buffer=noiseBuffer(c);if(filter){filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.7;source.connect(filter);filter.connect(gain)}}
    else {const oscillator=source as OscillatorNode;oscillator.type='triangle';oscillator.frequency.setValueAtTime(frequency,t);oscillator.frequency.exponentialRampToValueAtTime(Math.max(24,frequency*.45),t+duration);source.connect(gain)}
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+.008);gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    gain.connect(v.effectsOut)
    const event={source,gain,filter};this.transients.add(event)
    source.onended=()=>{source.disconnect();gain.disconnect();filter?.disconnect();this.transients.delete(event)}
    source.start();source.stop(t+duration+.02)
  }
  cue(name='checkpoint'){if(!this.remote&&!this.disposed)audioSystem.cue(name)}
  dispose(){
    this.disposed=true
    for(const event of this.transients){event.source.onended=null;try{event.source.stop()}catch{}event.source.disconnect();event.gain.disconnect();event.filter?.disconnect()}
    this.transients.clear()
    if(this.voice){for(const source of this.voice.sources){try{source.stop()}catch{}}for(const node of this.voice.nodes)node.disconnect()}
    this.voice=null
  }
}
