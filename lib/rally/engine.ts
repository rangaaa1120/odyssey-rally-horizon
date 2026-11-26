import * as THREE from 'three'
import { playerSteeringDemand, steeringAngle } from './handling'
import type { LanClient } from './lan/client'
import { LanModels } from './lan/models'
import { lanTiming } from './lan/timing'
import type { Pose } from './lan/protocol'
import type { RallySettings } from './save'
import { STAGES, route, terrainHeight, locateRoute, crossesGate, withEnvironment, type Stage } from './stages'
import { VEHICLES, type Vehicle } from './vehicles'
import { createState, stepPhysics, needsRecovery, FixedClock, STEP, type CarState, type Input } from './physics'
import { CAMERAS, RallyCamera, type CameraMode } from './camera'
import { RallyWorld } from './world'
import { buildCar, disposeObject, VehicleMotion } from './car-model'
import { RallyAudio } from './audio'
import { audioSystem } from './audio-system'
import { launchPhase, launchRPM } from './startup'
import { createAtmosphere } from './atmosphere'
import { RallyEffects } from './effects'
import { RallyRace, type RaceSave, type RaceTiming } from './rally-ai'
import { OpponentModels } from './opponent-models'
import {outdoorReflections,contactShadow,graphicsPreset} from './render-lighting'
import { LookInput } from './look-input'
import type { PhotoSettings, LookSettings } from './orbit-camera'
import {OpenWorld} from './open-world'
import {Exploration,nearestRoad,regionAt,safeWorldPose,worldHeight,WORLD_LOCATIONS,type ExplorationSave,type WorldPose} from './open-world-data'

export type Telemetry = { exploration?:ExplorationSave;race?:RaceTiming;throttle?:number;brake?:number;steering?:number;grounded?:boolean;slip?:number;wheelspin?:number; launch?:string;speed:number;time:number;progress:number;checkpoint:number;offRoad:boolean;rpm?:number;gear?:string;condition?:number;surface?:string;camera?:CameraMode;notice?:string;fps?:number;drawCalls?:number;triangles?:number }
export type RunSnapshot = { race?:RaceSave;splits?:number[]; time:number;checkpoint:number;condition:number;launchTime?:number }
export type EngineOptions = { exploration?:ExplorationSave;onExplorationSave?:(save:ExplorationSave)=>void;onView?:(photo:boolean,free:boolean)=>void; lan?:LanClient; appearance?:import('./vehicle-options').Appearance; bestSplits?:number[]; stage?:Stage;vehicle?:Vehicle;resume?:RunSnapshot;onAutosave?:(snapshot:RunSnapshot)=>void;onCamera?:(mode:CameraMode)=>void;onContextLost?:()=>void }
export const STAGE_LENGTH=1200
export const roadX=(distance:number)=>route(STAGES[0],distance).x
export class RallyEngine {
  private scene=new THREE.Scene()
  private renderer:THREE.WebGLRenderer
  private camera=new THREE.PerspectiveCamera(62,1,.1,650)
  private cameraRig:RallyCamera
  private car:THREE.Group
  private wheels:THREE.Group[]
  private body:THREE.Group
  private spinners:THREE.Group[]
  private brakeMaterial:THREE.MeshStandardMaterial
  private effects:RallyEffects
  private atmosphere:ReturnType<typeof createAtmosphere>
  private visualSteer=0
  private visualPitch=0
  private visualRoll=0
  private motion=new VehicleMotion()
  private world:RallyWorld|OpenWorld
  private exploration:Exploration|null=null
  private lastDiscovery=0
  private explorationHUD:ExplorationSave|undefined
  private state:CarState
  private rendered:CarState
  private previous:{x:number;y:number;z:number;heading:number}
  private stage:Stage
  private vehicle:Vehicle
  private input:Input={throttle:0,brake:0,steer:0,handbrake:false}
  private keys=new Map<string,Set<string>>()
  private clock=new FixedClock()
  private race!:RallyRace
  private opponents:OpponentModels|null
  private remote:LanModels|null=null
  private lastNetwork=0
  private networkPose:Pose=[0,0,0,0,0,0,0,0,0]
  private driveInput:Input={throttle:0,brake:0,steer:0,handbrake:false}
  private splits:number[]=[]
  private queryObstacles=(z:number,x:number)=>this.world.query(z,x)
  private time=0
  private launchTime=0
  private model:ReturnType<typeof buildCar>
  private cockpitPose={eye:new THREE.Vector3(),look:new THREE.Vector3(),up:new THREE.Vector3()}
  private checkpoint=0
  private frame=0
  private last=0
  private lastUI=0
  private lastSave=0
  private redraw=true
  private paused=false
  private finished=false
  private disposed=false
  private contextLost=false
  private resizeObserver:ResizeObserver
  private audio:RallyAudio
  private audioDetails={gear:0,surface:'gravel',grounded:true,rain:false,dt:0}
  private snapCamera=true
  private notice=''
  private noticeUntil=0
  private fps=60
  private gamepadButtons:boolean[]=[]
  private sun:THREE.DirectionalLight
  private headlights:THREE.SpotLight|null=null
  private reflection:THREE.WebGLRenderTarget
  private contact=contactShadow()
  private shadowTarget=new THREE.Vector3()
  private lookInput:LookInput
  private beforePhotoPaused=false
  private beforePhotoExposure=1.15

  constructor(private container:HTMLDivElement,private settings:RallySettings,private onUpdate:(data:Telemetry)=>void,private onFinish:(time:number,splits:number[])=>void,private onPause:()=>void,private options:EngineOptions={}){
    this.stage=withEnvironment(options.stage??STAGES[0],settings);this.vehicle=options.vehicle??VEHICLES[0]
    this.state=createState(this.stage);this.rendered={...this.state};this.previous={...this.state}
    const graphics=graphicsPreset(settings.quality)
    const textureQuality = settings.quality === 'ultra' ? 'high' : settings.quality
    this.renderer=new THREE.WebGLRenderer({antialias:graphics.dense,powerPreference:'high-performance'})
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,graphics.pixelRatio))
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08
    this.renderer.shadowMap.enabled=graphics.shadows;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap
    this.renderer.setClearColor(this.stage.sky);this.renderer.domElement.setAttribute('aria-label',`Playable 3D ${this.stage.name} rally stage`)
    container.appendChild(this.renderer.domElement)
    this.atmosphere=createAtmosphere(this.stage);this.scene.add(this.atmosphere.sky)
    this.reflection=outdoorReflections(this.renderer,this.atmosphere.sky);this.scene.environment=this.reflection.texture;this.scene.environmentIntensity=this.stage.timeOfDay==='night'?.25:.45
    this.scene.add(this.contact);this.contact.scale.set(this.vehicle.width*1.55,this.vehicle.wheelbase+2,1)
    this.scene.fog=new THREE.Fog(this.stage.sky,this.atmosphere.fogNear,this.atmosphere.fogFar * (settings.quality === 'low' ? .76 : settings.quality === 'medium' ? .9 : 1))
    const night=this.stage.timeOfDay==='night'
    this.scene.add(new THREE.HemisphereLight(night?'#91add4':this.stage.timeOfDay==='sunset'?'#f3dfdf':'#dcebf5',this.stage.ground,this.atmosphere.ambient))
    this.sun=new THREE.DirectionalLight(this.atmosphere.sunColor,this.atmosphere.sunIntensity)
    this.sun.castShadow=graphics.shadows;this.sun.shadow.mapSize.set(graphics.shadowSize,graphics.shadowSize);this.sun.shadow.camera.near=.5;this.sun.shadow.camera.far=200;this.sun.shadow.camera.left=-30;this.sun.shadow.camera.right=30;this.sun.shadow.camera.top=30;this.sun.shadow.camera.bottom=-30;this.sun.shadow.normalBias=.035;this.sun.shadow.bias=-.00008
    this.scene.add(this.sun,this.sun.target)
    this.world=this.stage.openWorld?new OpenWorld(this.stage,graphics.dense,textureQuality):new RallyWorld(this.stage,graphics.dense,textureQuality);this.scene.add(this.world.group)
    if(this.stage.openWorld)this.exploration=new Exploration(options.exploration)
    const model=buildCar(this.vehicle,options.appearance?.paint??settings.color,!!this.stage.campaign,options.appearance);this.model=model;this.car=model.car;this.body=model.body;this.wheels=model.wheels;this.spinners=model.spinners;this.brakeMaterial=model.brakeMaterial;this.scene.add(this.car)
    this.effects=new RallyEffects(this.stage,graphics.dense);this.scene.add(this.effects.group)
    if(night||this.stage.rain||this.stage.weather==='MIST'){this.headlights=new THREE.SpotLight('#fff2cf',night?65:this.stage.weather==='HEAVY_RAIN'?30:22,night?70:42,.52,.6,1);this.scene.add(this.headlights,this.headlights.target)}
    this.cameraRig=new RallyCamera(this.camera,settings.camera==='chase'?'close':settings.camera??'close');this.audio=new RallyAudio(100,this.stage.campaign?.music,this.vehicle.id)
    this.cameraRig.orbit.minimumDistance=Math.max(4.2,this.vehicle.wheelbase*.65+1.7)
    this.lookInput=new LookInput(this.renderer.domElement,()=>!this.paused&&this.cameraRig.mode==='free'||this.cameraRig.photo,(x,y)=>this.cameraRig.orbit.rotate(x,y),amount=>this.cameraRig.orbit.configure({distance:this.cameraRig.orbit.settings.distance+amount}))
    audioSystem.setRaceContext(this.stage.campaign?.order)
    this.opponents=options.lan||this.stage.openWorld?null:new OpponentModels(this.scene)
    if(options.lan)this.remote=new LanModels(this.scene)
    this.reset()
    if(options.resume){this.launchTime=options.resume.launchTime??7;this.time=options.resume.time;this.checkpoint=options.resume.checkpoint;this.state=createState(this.stage,this.checkpoint,options.resume.condition);this.previous={...this.state};this.splits=options.resume.splits?.slice(0,this.checkpoint)??[];this.race=new RallyRace(this.stage,options.resume.race?.difficulty??settings.aiDifficulty??'normal',options.resume.race);if(!options.resume.race){this.race.time=this.time;this.race.racers.forEach(r=>r.hold+=this.time);this.notice='AI JOINED AT RESUME · PREVIOUS SPLITS UNAVAILABLE';this.noticeUntil=this.time+6}this.setPaused(true)}
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize()
    window.addEventListener('keydown',this.keydown);window.addEventListener('keyup',this.keyup);window.addEventListener('blur',this.blur)
    window.addEventListener('pointerup',this.releasePointer,true);window.addEventListener('pointercancel',this.releasePointer,true)
    window.addEventListener('pagehide',this.pagehide);document.addEventListener('visibilitychange',this.visibility)
    this.renderer.domElement.addEventListener('webglcontextlost',this.lost)
    if(options.lan){
      const lan=options.lan
      const applyPose=(checkpoint:number,p:Pose)=>{this.checkpoint=checkpoint;this.state=createState(this.stage,checkpoint,this.state.condition);this.state.x=p[0];this.state.y=p[1];this.state.z=p[2];this.state.heading=p[3];this.previous={...this.state};this.snapCamera=true;this.clearInput();this.clock.reset()}
      if(lan.me?.pose)applyPose(0,lan.me.pose)
      lan.onRecovery=applyPose;lan.loaded()
    }
    this.frame=requestAnimationFrame(this.loop)
  }
  setInput(code:string,active:boolean,source='touch'){
    if(active){if(this.paused||this.finished||this.disposed||this.contextLost||this.keys.get(code)?.has(source))return;if(!this.keys.has(code))this.keys.set(code,new Set());this.keys.get(code)!.add(source)}
    else{this.keys.get(code)?.delete(source);if(!this.keys.get(code)?.size)this.keys.delete(code)}
    // Apply press/release immediately; the existing fixed-step physics stays unchanged.
    this.readDigitalInput()
    if(active){this.audio.unlock();if(code==='Enter'||code==='KeyW'||code==='ArrowUp')this.ignite()}
  }
  private readDigitalInput(){
    this.input.throttle=Number(this.keys.has('KeyW')||this.keys.has('ArrowUp'))
    this.input.brake=Number(this.keys.has('KeyS')||this.keys.has('ArrowDown'))
    this.input.steer=Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft'))
    this.input.handbrake=this.keys.has('Space')
  }
  private clearInput(){this.keys.clear();this.readDigitalInput()}
  setPaused(value:boolean){
    if(this.cameraRig.photo&&!value)return
    const changed=this.paused!==value
    this.paused=value;this.redraw=true;this.clearInput();this.last=0;this.clock.reset()
    audioSystem.setPaused(value)
    if(changed)audioSystem.cue(value?'pause':'resume')
    this.audio.update(0,0,0,0,true)
    this.remote?.silence()
    if(value)this.autosave()
  }
  ignite(){if(!this.paused&&!this.finished&&this.launchTime===0){this.launchTime=.001;this.state.engineState='starting';this.autosave()}}
  snapshot():RunSnapshot{return {race:this.race.snapshot(),splits:[...this.splits],launchTime:this.launchTime,time:this.time,checkpoint:this.checkpoint,condition:this.state.condition}}
  private autosave(){if(this.exploration){this.exploration.position={x:this.state.x,z:this.state.z,heading:this.state.heading};this.options.onExplorationSave?.(this.exploration.snapshot());return}if(!this.options.lan&&!this.finished)this.options.onAutosave?.(this.snapshot())}
  reset(){
    this.race=new RallyRace(this.stage,this.settings.aiDifficulty??'normal',undefined,this.options.lan||this.stage.openWorld?0:4);this.splits=[]
    this.state=createState(this.stage);this.previous={...this.state};this.time=0;this.checkpoint=0;this.finished=false;this.redraw=true;this.clearInput();this.clock.reset();this.last=0;this.lastSave=0;this.notice='';this.snapCamera=true
    this.launchTime=0;this.state.engineState='off';this.state.rpm=0;this.audio.resetStartup();this.effects.reset();this.visualSteer=0;this.visualPitch=0;this.visualRoll=0
    if(this.exploration){this.placeWorld(this.exploration.position);this.launchTime=7;this.state.engineState='running';this.state.rpm=850;this.explorationHUD=this.exploration.snapshot()}
    this.onUpdate({exploration:this.explorationHUD,launch:this.stage.openWorld?undefined:'ENGINE OFF',speed:0,time:0,progress:0,checkpoint:0,offRoad:false,condition:100,camera:this.cameraRig.mode})
  }
  recover(){
    if(this.paused||this.finished||this.launchTime<5.3)return
    audioSystem.cue('recover')
    if(this.options.lan){this.options.lan.recover();return}
    if(this.exploration){const p=nearestRoad(this.state.x,this.state.z);this.placeWorld({x:p.x,z:p.z,heading:p.heading});this.notice='BACK ON THE NEAREST ROAD';this.noticeUntil=this.time+3;this.autosave();return}
    this.state=createState(this.stage,this.checkpoint,this.state.condition);this.previous={...this.state};this.clearInput();this.clock.reset();this.snapCamera=true
    this.notice='RECOVERED · TIME RETAINED';this.noticeUntil=this.time+3;this.autosave()
  }
  private placeWorld(position:WorldPose){
    const p=safeWorldPose(position),condition=this.state.condition
    this.state=createState(this.stage,0,condition);Object.assign(this.state,p,{y:worldHeight(p.x,p.z),engineState:'running',rpm:850});this.state.contacts.fill(this.state.y)
    this.previous={...this.state};Object.assign(this.rendered,this.state);this.clearInput();this.clock.reset();this.snapCamera=true;this.effects.reset()
    if(this.world instanceof OpenWorld)this.world.warmup(p.x,p.z)
    if(this.exploration)this.exploration.position=p
  }
  setDestination(id:string|null){if(!this.exploration||id&&!this.exploration.discovered.has(id))return;this.exploration.destination=id;this.explorationHUD=this.exploration.snapshot();this.autosave()}
  explorationSnapshot(){if(!this.exploration)return undefined;this.exploration.position={x:this.state.x,z:this.state.z,heading:this.state.heading};return this.exploration.snapshot()}
  serviceWorld(id:string){const place=WORLD_LOCATIONS.find(l=>l.id===id);if(!this.exploration||place?.kind!=='service'||Math.abs(this.state.speed)>2||Math.hypot(this.state.x-place.x,this.state.z-place.z)>35)return;this.state.condition=100;this.notice='SERVICE COMPLETE · VEHICLE REPAIRED';this.noticeUntil=this.time+4;this.autosave()}
  cycleCamera(){if(this.cameraRig.photo)return;if(this.cameraRig.mode==='free')this.toggleFree();this.redraw=true;const index=CAMERAS.indexOf(this.cameraRig.mode as typeof CAMERAS[number]);this.cameraRig.mode=CAMERAS[(index+1)%CAMERAS.length];this.options.onCamera?.(this.cameraRig.mode)}
  toggleFree(){if(this.cameraRig.photo||this.finished)return;this.lookInput.clear();this.cameraRig.toggleFree(this.rendered);this.redraw=true;this.options.onView?.(false,this.cameraRig.mode==='free')}
  resetLook(){this.cameraRig.orbit.reset(this.rendered);this.redraw=true}
  configureLook(settings:LookSettings){this.cameraRig.orbit.look={...settings}}
  get photoSettings(){return {...this.cameraRig.orbit.settings}}
  configurePhoto(settings:Partial<PhotoSettings>){if(!this.cameraRig.photo)return;this.cameraRig.orbit.configure(settings);this.renderer.toneMappingExposure=this.cameraRig.orbit.settings.exposure}
  setPhoto(active:boolean){
    if(active===this.cameraRig.photo||active&&(this.options.lan||this.finished||this.contextLost))return
    this.lookInput.clear()
    if(active){this.beforePhotoPaused=this.paused;this.beforePhotoExposure=this.renderer.toneMappingExposure;this.setPaused(true)}
    this.cameraRig.setPhoto(active,this.rendered)
    if(!active){this.renderer.toneMappingExposure=this.beforePhotoExposure;this.setPaused(this.beforePhotoPaused)}
    this.redraw=true;this.options.onView?.(active,this.cameraRig.mode==='free')
  }
  capturePhoto():Promise<Blob>{
    if(!this.cameraRig.photo||this.contextLost||this.disposed)return Promise.reject(new Error('Enter Photo Mode before capturing.'))
    // Render and read in the same task: no permanently preserved drawing buffer needed.
    this.renderer.render(this.scene,this.camera)
    return new Promise((resolve,reject)=>this.renderer.domElement.toBlob(blob=>blob?resolve(blob):reject(new Error('Image capture is unavailable in this browser.')),'image/png'))
  }
  private keydown=(event:KeyboardEvent)=>{
    if(this.cameraRig.photo&&(event.code==='Escape'||event.code==='KeyP')&&!event.repeat){event.preventDefault();this.setPhoto(false);return}
    if(event.isComposing||event.keyCode===229||document.querySelector('dialog[open]')||(event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable=true]')))return
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code))event.preventDefault()
    if(this.cameraRig.photo)return
    if(event.code==='KeyP'&&!event.repeat){event.preventDefault();this.setPhoto(true);return}
    if(event.code==='KeyF'&&!event.repeat&&!this.paused){event.preventDefault();this.toggleFree();return}
    if(event.code==='Escape'&&!event.repeat&&this.cameraRig.mode==='free'){this.toggleFree();return}
    if(event.code==='Escape'&&!event.repeat&&!this.paused&&!this.finished){this.setPaused(true);this.onPause();return}
    if(event.code==='KeyR'&&!event.repeat)this.recover()
    if(event.code==='KeyC'&&!event.repeat&&!this.paused)this.cycleCamera()
    this.setInput(event.code,true,'keyboard')
  }
  private keyup=(event:KeyboardEvent)=>this.setInput(event.code,false,'keyboard')
  private releasePointer=(event:PointerEvent)=>{
    const source='touch-'+event.pointerId
    for(const [code,sources] of this.keys){sources.delete(source);if(!sources.size)this.keys.delete(code)}
    this.readDigitalInput()
  }
  private blur=()=>{this.clearInput();if(!this.paused&&!this.finished){this.setPaused(true);this.onPause()}}
  private visibility=()=>{if(document.hidden)this.blur()}
  private pagehide=()=>this.autosave()
  private lost=(event:Event)=>{event.preventDefault();this.contextLost=true;this.setPaused(true);this.options.onContextLost?.()}
  private resize(){this.redraw=true;const {clientWidth:w,clientHeight:h}=this.container;this.renderer.setSize(w,h);this.camera.aspect=w/Math.max(1,h);this.camera.updateProjectionMatrix()}
  private pollInput(){
    this.readDigitalInput()
    let pad:Gamepad|null=null;try{const pads=navigator.getGamepads?.();if(pads)for(let i=0;i<pads.length;i++){if(pads[i]?.connected){pad=pads[i];break}}}catch{}
    if(!pad){this.gamepadButtons.length=0;return}
    const digitalSteer=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||this.keys.has('KeyD')||this.keys.has('ArrowRight')
    const axis=pad.axes[0]??0;if(!digitalSteer&&Math.abs(axis)>.13)this.input.steer=Math.sign(axis)*(Math.abs(axis)-.13)/.87
    this.input.throttle=Math.max(this.input.throttle,pad.buttons[7]?.value??0);this.input.brake=Math.max(this.input.brake,pad.buttons[6]?.value??0);this.input.handbrake ||= !!pad.buttons[0]?.pressed
    const camera=!!pad.buttons[3]?.pressed,recover=!!pad.buttons[2]?.pressed,pause=!!pad.buttons[9]?.pressed
    if(camera&&!this.gamepadButtons[3])this.cycleCamera()
    if(recover&&!this.gamepadButtons[2])this.recover()
    if(pause&&!this.gamepadButtons[9]){this.setPaused(true);this.onPause()}
    this.gamepadButtons[3]=camera;this.gamepadButtons[2]=recover;this.gamepadButtons[9]=pause
    if(this.input.throttle>.1)this.ignite()
  }
  private loop=(now:number)=>{
    if(this.disposed)return
    this.frame=requestAnimationFrame(this.loop)
    // Pause overlays need a single settled frame, not another full 3D render every refresh.
    if(this.contextLost||(this.paused&&!this.redraw&&!this.cameraRig.photo)){this.last=now;return}
    this.redraw=false
    const delta=Math.min((now-(this.last||now))/1000,.1);this.last=now;if(delta>0)this.fps+=(1/delta-this.fps)*.03
    const lan=this.options.lan
    if(lan){
      this.time=lan.me?.finish??lan.elapsed
      this.launchTime=lan.room?.phase==='loading'?0:Math.max(.001,Math.min(7,5.3+(lan.now-(lan.room?.startAt??lan.now))/1000))
      if(!lan.healthy)this.clearInput()
      const me=lan.me
      if(me){if(me.checkpoint>this.checkpoint&&me.finish===null)this.audio.cue();this.checkpoint=me.checkpoint;this.splits=me.splits;if(me.finish!==null&&!this.finished){this.finished=true;this.clearInput();this.audio.cue('finish');this.onFinish(me.finish,me.splits)}}
    }
    let alpha=1
    if(!this.paused&&!this.contextLost){
      this.pollInput()
      Object.assign(this.driveInput,this.input)
      if(!this.paused&&(!lan||(lan.healthy&&lan.room?.phase==='race'&&lan.now>=lan.room.startAt&&!lan.me?.dnf)))alpha=this.clock.advance(delta,()=>{
        if(this.finished){this.race.advance(STEP,this.queryObstacles);return}
        if(this.launchTime<5.3){if(this.launchTime>0)this.launchTime+=STEP;this.state.rpm=launchRPM(this.launchTime);this.state.engineState=this.launchTime===0?'off':this.launchTime<1.8?'starting':'running';return}
        this.launchTime=Math.min(7,this.launchTime+STEP);this.state.engineState='running'
        this.previous.x=this.state.x;this.previous.y=this.state.y;this.previous.z=this.state.z;this.previous.heading=this.state.heading
        this.driveInput.steer=playerSteeringDemand(this.input.steer,this.state.speed,this.state.grip,this.vehicle.wheelbase,this.vehicle.steerResponse,this.settings.steeringSensitivity,this.input.handbrake)
        stepPhysics(this.state,this.driveInput,this.stage,this.vehicle,this.world.query(this.state.z,this.state.x));if(!lan)this.time+=STEP;if(!this.stage.openWorld)this.race.advance(STEP,this.queryObstacles)
        if(needsRecovery(this.state,this.stage)){this.recover();return}
        if(!lan&&!this.stage.openWorld&&crossesGate(this.stage,this.checkpoint,this.previous,this.state)){
          this.splits[this.checkpoint]=this.time;this.checkpoint++;this.audio.cue(this.checkpoint===this.stage.gates.length?'finish':'checkpoint')
          if(this.checkpoint===this.stage.gates.length){this.finished=true;this.clearInput();this.audio.update(0,0,0,0,true);this.onFinish(this.time,[...this.splits])}
          else{this.notice=`CHECKPOINT ${this.checkpoint} / ${this.stage.gates.length}`;this.noticeUntil=this.time+3;this.lastSave=this.time;this.autosave()}
        }
      })
      if(this.time-this.lastSave>5){this.lastSave=this.time;this.autosave()}
    }
    if(lan&&now-this.lastNetwork>=50){
      this.lastNetwork=now;const p=this.networkPose,s=this.state
      p[0]=s.x;p[1]=s.y;p[2]=s.z;p[3]=s.heading;p[4]=this.visualPitch;p[5]=this.visualRoll;p[6]=s.speed;p[7]=s.steering;p[8]=s.brake;lan.pose(p)
    }
    if(this.finished)alpha=1
    Object.assign(this.rendered,this.state)
    this.rendered.x=THREE.MathUtils.lerp(this.previous.x,this.state.x,alpha);this.rendered.y=THREE.MathUtils.lerp(this.previous.y,this.state.y,alpha);this.rendered.z=THREE.MathUtils.lerp(this.previous.z,this.state.z,alpha);this.rendered.heading=THREE.MathUtils.lerp(this.previous.heading,this.state.heading,alpha)
    const s=this.rendered,visualDt=this.paused||this.finished?0:delta,ease=1-Math.exp(-visualDt*12)
    const contacts=this.state.contacts
    const pitch=s.grounded?Math.atan2(contacts[0]+contacts[2]-contacts[1]-contacts[3],2*this.vehicle.wheelbase):-s.pitch
    const roll=s.grounded?Math.atan2(contacts[2]+contacts[3]-contacts[0]-contacts[1],2*this.vehicle.width):s.roll
    if(this.snapCamera){this.visualPitch=pitch;this.visualRoll=roll}
    this.visualPitch+=(pitch-this.visualPitch)*ease;this.visualRoll+=(roll-this.visualRoll)*ease
    this.motion.update(s,visualDt,this.vehicle.suspension,this.snapCamera)
    this.visualSteer=-steeringAngle(s.speed,s.steering,this.vehicle.steerResponse??1,this.vehicle.wheelbase)
    this.car.position.set(s.x,s.y,s.z);this.car.rotation.set(this.visualPitch,s.heading,this.visualRoll,'YXZ')
    this.body.position.y=this.motion.offset.y+(this.vehicle.rideHeight??0)
    this.body.rotation.set(this.motion.offset.x,0,this.motion.offset.z)
    this.brakeMaterial.emissiveIntensity=this.input.brake>0||this.input.handbrake?2.5:.3
    const sinPitch=Math.sin(this.visualPitch),sinRoll=Math.sin(this.visualRoll),travel=.18*this.vehicle.suspension
    for(let index=0;index<this.wheels.length;index++){
      const wheel=this.wheels[index]
      const radius=this.model.wheelRadius
      this.spinners[index].rotation.x-=(s.speed+s.wheelspin*8+this.motion.yawRate*wheel.position.x*this.car.scale.x)*visualDt/radius
      wheel.rotation.y=index%2===0?this.visualSteer*(1+Math.sign(this.visualSteer)*wheel.position.x*.1):0
      const groundOffset=(contacts[index]-s.y+sinPitch*wheel.position.z*this.car.scale.z-sinRoll*wheel.position.x*this.car.scale.x)/this.car.scale.y
      // Visual bump stop follows the body's motion and authored wheel well.
      // Contact forces and the simulation's suspension remain unchanged.
      const bumpStop=this.model.wheelWellClearance+this.body.position.y-Math.sin(this.body.rotation.x)*wheel.position.z+Math.sin(this.body.rotation.z)*wheel.position.x-.02
      const target=radius+(s.grounded?THREE.MathUtils.clamp(groundOffset,-travel,Math.min(travel,Math.max(.012,bumpStop))):-travel)
      wheel.position.y+=(target-wheel.position.y)*(this.snapCamera?1:ease)
    }
    this.world.update(s.x,s.y,s.z,visualDt,this.checkpoint);this.effects.update(s,visualDt,this.input.brake>.2||this.input.handbrake)
    this.atmosphere.sky.position.set(s.x,s.y,s.z)
    const texel=60/this.sun.shadow.mapSize.x
    this.shadowTarget.set(Math.round(s.x/texel)*texel,s.y,Math.round(s.z/texel)*texel)
    this.sun.position.copy(this.atmosphere.direction).multiplyScalar(90).add(this.shadowTarget);this.sun.target.position.copy(this.shadowTarget)
    const ground=terrainHeight(this.stage,s.x,s.z);this.contact.position.set(s.x,ground+.045,s.z);this.contact.quaternion.copy(this.car.quaternion);this.contact.rotateX(-Math.PI/2);this.contact.material.opacity=.58*Math.exp(-Math.max(0,s.y-ground)*.7)
    if(this.headlights){this.headlights.position.set(s.x-Math.sin(s.heading)*2.05,s.y+1.1,s.z-Math.cos(s.heading)*2.05);this.headlights.target.position.set(s.x-Math.sin(s.heading)*25,s.y-.5,s.z-Math.cos(s.heading)*25)}
    const inside=!this.cameraRig.photo&&(this.cameraRig.mode==='cockpit'||this.cameraRig.mode==='cockpit-wide')
    this.contact.visible=!inside
    this.model.showCockpit(inside);this.model.exterior.visible=true;this.model.interior.visible=true;this.wheels.forEach(w=>w.visible=!inside)
    this.model.updateCockpit(s,visualDt,inside)
    if(s.grounded)this.model.updateDirt(s.speed*visualDt,s.surface,!!this.stage.rain)
    if(inside){
      // Only the seat's ancestor chain is needed here; the renderer updates the full model once.
      this.model.interior.updateWorldMatrix(true,false)
      const seat=this.cameraRig.mode==='cockpit'?this.model.driverSeat:this.model.wideSeat
      this.cockpitPose.eye.copy(seat.position).applyMatrix4(this.model.interior.matrixWorld)
      this.cockpitPose.look.set(seat.position.x,seat.position.y-.65,seat.position.z-15).applyMatrix4(this.model.interior.matrixWorld)
      this.cockpitPose.up.set(0,1,0).transformDirection(this.model.interior.matrixWorld)
    }
    this.cameraRig.update(s,this.stage,this.world.query(s.z,s.x),this.cameraRig.photo?delta:visualDt,!!this.settings.reducedMotion,this.snapCamera,inside?this.cockpitPose:undefined);this.snapCamera=false
    this.car.visible=true
    this.opponents?.update(this.race,s,this.paused?0:delta,this.settings.quality==='ultra'?245:this.settings.quality==='high'?190:120,this.camera.position)
    if(lan)this.remote?.update(lan,delta,s,this.paused||!lan.healthy)
    if(!this.contextLost)this.renderer.render(this.scene,this.camera)
    const gear=s.engineState!=='running'?'N':s.gear<0?'R':String(s.gear),rpm=s.rpm
    const detail=this.audioDetails;detail.gear=s.gear;detail.surface=s.surface;detail.grounded=s.grounded;detail.rain=!!this.stage.rain;detail.dt=delta
    this.audio.update(lan&&this.launchTime<5.3?launchRPM(this.launchTime):rpm,s.speed,s.slip*(s.surface==='mud'?1.4:1),s.impact,this.paused||this.finished||!!(lan&&!lan.healthy),s.throttle,launchPhase(this.launchTime),s.revMatch,detail)
    if(now-this.lastUI>100){
      if(this.exploration&&now-this.lastDiscovery>300){this.lastDiscovery=now;const message=this.exploration.update(s.x,s.z,s.heading);if(message){this.notice=message;this.noticeUntil=this.time+5;this.autosave()}this.explorationHUD=this.exploration.snapshot()}
      this.lastUI=now;const r=locateRoute(this.stage,s.x,s.z),offRoad=r.separation>r.width/2
      let soundRegion:string=this.stage.openWorld?regionAt(s.x,s.z).id:this.stage.biome
      if(this.stage.campaign)for(const section of this.stage.campaign.sections)if(r.distance/this.stage.length>=section.at)soundRegion=section.biome
      audioSystem.setEnvironment(soundRegion,this.stage.timeOfDay==='night')
      const missed=this.stage.gates[this.checkpoint]!==undefined&&r.distance>this.stage.gates[this.checkpoint]+10
      this.onUpdate({exploration:this.explorationHUD,race:this.stage.openWorld?undefined:lan?lanTiming(lan):this.race.timing({distance:Math.min(this.stage.length,r.distance),checkpoint:this.checkpoint,time:this.time,finish:this.finished},this.splits,this.options.bestSplits),throttle:s.throttle,brake:s.brake,steering:s.steering,grounded:s.grounded,slip:s.slip,wheelspin:s.wheelspin,launch:lan?(lan.room?.phase==='loading'?'WAITING FOR DRIVERS':lan.now<(lan.room?.startAt??0)?String(Math.ceil(((lan.room?.startAt??0)-lan.now)/1000)):undefined):launchPhase(this.launchTime),speed:Math.abs(s.speed)*3.6,time:this.stage.openWorld?0:this.time,progress:THREE.MathUtils.clamp(r.distance/this.stage.length,0,1),checkpoint:this.checkpoint,offRoad,rpm,gear,condition:s.condition,surface:s.grounded?`${this.stage.rain&&s.surface!=='mud'?'wet ':''}${s.surface}`:'airborne',camera:this.cameraRig.mode,notice:missed?'MISSED GATE · RECOVER TO RETRY':this.noticeUntil>this.time?this.notice:'',fps:Math.round(this.fps),drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles})
    }
  }
  dispose(){
    this.lookInput.dispose()
    if(this.disposed)return;this.disposed=true;this.autosave();cancelAnimationFrame(this.frame);this.resizeObserver.disconnect()
    window.removeEventListener('keydown',this.keydown);window.removeEventListener('keyup',this.keyup);window.removeEventListener('blur',this.blur);window.removeEventListener('pagehide',this.pagehide);document.removeEventListener('visibilitychange',this.visibility);this.renderer.domElement.removeEventListener('webglcontextlost',this.lost)
    window.removeEventListener('pointerup',this.releasePointer,true);window.removeEventListener('pointercancel',this.releasePointer,true)
    if(this.options.lan)this.options.lan.onRecovery=null
    this.audio.dispose();this.remote?.dispose();audioSystem.setPaused(false);this.scene.environment=null;this.reflection.dispose();if(this.world instanceof OpenWorld){this.scene.remove(this.world.group);this.world.dispose()}disposeObject(this.scene);this.sun.shadow.dispose();this.renderer.dispose();this.renderer.domElement.remove()
  }
}
