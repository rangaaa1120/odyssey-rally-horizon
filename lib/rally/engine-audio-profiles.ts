export type EngineAudioFamily='v8'|'rotary'|'turbo-four'|'sports'|'classic-four'|'heavy'
export type EngineAudioProfile={
  family:EngineAudioFamily;label:string
  /** Relative combustion pulses across one synthesized two-revolution cycle. */
  pulses:readonly (readonly [phase:number,strength:number])[]
  brightness:number;intakeOrder:number;intake:number;rumble:number;flutter:number;turbo:number;pops:boolean;tone:number
}

// These are original, synthesized fictional powertrains, not recordings or claims
// about the real engines in the vehicles that inspired the body categories.
export const ENGINE_AUDIO_TYPES:Readonly<Record<EngineAudioFamily,EngineAudioProfile>>={
  v8:{family:'v8',label:'Cross-pulse V8',pulses:[[0,1],[.115,.64],[.25,.9],[.39,.72],[.5,1],[.615,.68],[.75,.91],[.89,.7]],brightness:.82,intakeOrder:2,intake:.8,rumble:1.55,flutter:.18,turbo:0,pops:true,tone:.95},
  rotary:{family:'rotary',label:'Twin-rotor turbo',pulses:[[0,1],[1/6,.96],[2/6,1],[3/6,.97],[4/6,1],[5/6,.95]],brightness:1.62,intakeOrder:3,intake:1.35,rumble:.28,flutter:.035,turbo:.75,pops:true,tone:1.12},
  'turbo-four':{family:'turbo-four',label:'Turbo rally four',pulses:[[0,1],[.247,.77],[.5,.97],[.747,.8]],brightness:1.18,intakeOrder:2,intake:1,rumble:.8,flutter:.105,turbo:1,pops:true,tone:1},
  sports:{family:'sports',label:'Naturally aspirated sport six',pulses:[[0,1],[1/6,.91],[2/6,.96],[.5,1],[4/6,.92],[5/6,.97]],brightness:1.43,intakeOrder:3,intake:1.45,rumble:.65,flutter:.035,turbo:0,pops:false,tone:1.06},
  'classic-four':{family:'classic-four',label:'Classic rally four',pulses:[[0,1],[.254,.68],[.5,.93],[.754,.72]],brightness:.92,intakeOrder:2,intake:1.15,rumble:.95,flutter:.2,turbo:0,pops:false,tone:.93},
  heavy:{family:'heavy',label:'Heavy compression-six',pulses:[[0,1],[.164,.74],[.333,.88],[.5,1],[.664,.73],[.833,.9]],brightness:.57,intakeOrder:1.5,intake:.62,rumble:1.7,flutter:.16,turbo:.5,pops:false,tone:.76},
}

const variant=(family:EngineAudioFamily,variation:Partial<EngineAudioProfile>={}):EngineAudioProfile=>({...ENGINE_AUDIO_TYPES[family],...variation})
export const ENGINE_AUDIO_PROFILES:Readonly<Record<string,EngineAudioProfile>>={
  'spec-01':variant('turbo-four'),
  'swift-02':variant('classic-four',{tone:1.06,brightness:1.1}),
  'rover-03':variant('heavy',{tone:.83}),
  'apex-04':variant('rotary',{label:'Odyssey high-rev twin-rotor',brightness:1.72,turbo:1}),
  'falcon-rs4':variant('turbo-four',{tone:1.04,brightness:1.27}),
  'vortex-xr':variant('turbo-four',{tone:.96,turbo:1.25,rumble:1}),
  'strada-hf':variant('classic-four',{brightness:1.14,intake:1.3}),
  'auron-qr':variant('turbo-four',{label:'Heritage turbo four',brightness:.9,flutter:.2,tone:.91}),
  'raven-911r':variant('sports',{tone:.95,rumble:.8}),
  'kairo-gt':variant('rotary',{tone:1.04,turbo:.8}),
  'titan-grx':variant('v8',{tone:1.06,brightness:1}),
  'raptor-gt':variant('v8',{brightness:1.25,intake:1.1,tone:1.13}),
  'atlas-x4':variant('heavy',{tone:.8,rumble:1.5}),
  'terra-4x':variant('classic-four',{label:'Utility long-stroke four',tone:.82,rumble:1.45,brightness:.72}),
  'ridgeback-x':variant('v8',{label:'Rally raid V8',tone:.86,rumble:1.8,brightness:.7}),
  'overland-80':variant('heavy',{tone:.7,rumble:1.9,brightness:.49}),
}
export const engineAudioProfile=(id:string)=>ENGINE_AUDIO_PROFILES[id]??ENGINE_AUDIO_PROFILES['spec-01']

/** Band-limited harmonic coefficients, built once per profile/context. */
export function engineHarmonics(profile:EngineAudioProfile){
  const real=new Float32Array(49),imag=new Float32Array(49)
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const damping=Math.exp(-harmonic/(7+profile.brightness*12))/Math.pow(harmonic,.22)
    for(const [phase,strength] of profile.pulses){
      const angle=phase*Math.PI*2*harmonic
      real[harmonic]+=Math.cos(angle)*strength*damping
      imag[harmonic]-=Math.sin(angle)*strength*damping
    }
  }
  return {real,imag}
}
