import * as THREE from 'three'
import {buildCar,disposeObject} from '../car-model'
import {getVehicle} from '../vehicles'
import type {LanClient} from './client'
import {RallyAudio,type DrivingAudioDetails} from '../audio'
import type {LanPlayer} from './protocol'
// Build once per roster entry. Remote interpolation does not touch local physics/camera.
export class LanModels {
  private models=new Map<string,ReturnType<typeof buildCar>>()
  private voices=new Map<string,{audio:RallyAudio;vehicle:ReturnType<typeof getVehicle>;speed:number}>()
  private nearest:(LanPlayer|null)[]=[null,null,null]
  private distances=new Float64Array(3)
  private audioDetails:DrivingAudioDetails={dt:.05,gain:0}
  private audioElapsed=.05
  private silent=true
  private audioDisposed=false
  constructor(private scene:THREE.Scene){}
  update(client:LanClient,dt:number,listener:{x:number;y:number;z:number},muted=false){
    const players=client.room?.players??[],time=client.now-100
    for(const p of players){
      if(p.id===client.id)continue
      let m=this.models.get(p.id)
      if(!m){m=buildCar(getVehicle(p.vehicleId),p.appearance.paint,false,p.appearance);m.interior.removeFromParent();disposeObject(m.interior);m.car.traverse(o=>{o.castShadow=false});this.models.set(p.id,m);this.scene.add(m.car)}
      const sample=client.samples.get(p.id);if(!sample)continue
      let left=(sample.index-sample.count+7)%6,right=left
      for(let i=1;i<sample.count;i++){right=(left+1)%6;if(sample.times[right]>=time)break;left=right}
      const a=sample.poses[left],b=sample.poses[right],span=Math.max(1,sample.times[right]-sample.times[left]),t=THREE.MathUtils.clamp((time-sample.times[left])/span,0,1)
      // A recovery teleport must snap, not sweep the opponent through the scenery.
      const blend=(a[0]-b[0])**2+(a[2]-b[2])**2>900?1:t
      m.car.position.set(THREE.MathUtils.lerp(a[0],b[0],blend),THREE.MathUtils.lerp(a[1],b[1],blend),THREE.MathUtils.lerp(a[2],b[2],blend))
      m.car.rotation.set(THREE.MathUtils.lerp(a[4],b[4],blend),a[3]+Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]))*blend,THREE.MathUtils.lerp(a[5],b[5],blend),'YXZ')
      m.brakeMaterial.emissiveIntensity=b[8]>.15?2.5:.3
      const wheelRadius=m.wheelRadius
      for(let j=0;j<4;j++){m.wheels[j].rotation.y=j%2===0?-b[7]*.42:0;m.spinners[j].rotation.x-=b[6]*dt/wheelRadius}
      // Normal frustum culling only; never fade or hide nearby/finished opponents.
      m.car.visible=true
    }
    for(const [id,m]of this.models)if(!players.some(p=>p.id===id)){m.car.removeFromParent();disposeObject(m.car);this.models.delete(id)}
    if(this.audioDisposed)return
    if(muted||!client.healthy||client.room?.phase!=='race'||time+100<client.room.startAt){this.silence();return}
    this.audioElapsed+=dt
    if(this.audioElapsed<.05)return
    const audioDt=Math.min(.2,this.audioElapsed);this.audioElapsed=0
    this.nearest.fill(null);this.distances.fill(Infinity)
    // Three bounded slots, no sorting or new arrays in the render/update loop.
    for(const p of players){
      if(p.id===client.id||!p.connected||p.dnf||p.finish!==null||!p.pose)continue
      const m=this.models.get(p.id);if(!m||!client.samples.has(p.id))continue
      const x=m.car.position.x-listener.x,y=m.car.position.y-listener.y,z=m.car.position.z-listener.z,distance=x*x+y*y+z*z
      if(distance>3600)continue
      for(let i=0;i<3;i++)if(distance<this.distances[i]){
        for(let j=2;j>i;j--){this.distances[j]=this.distances[j-1];this.nearest[j]=this.nearest[j-1]}
        this.distances[i]=distance;this.nearest[i]=p;break
      }
    }
    for(const [id,voice]of this.voices){
      let selected=false
      for(let i=0;i<3;i++)if(this.nearest[i]?.id===id){selected=true;break}
      if(!selected){voice.audio.dispose();this.voices.delete(id)}
    }
    this.audioDetails.dt=audioDt
    for(let i=0;i<3;i++){
      const p=this.nearest[i];if(!p?.pose)continue
      const speed=Math.abs(p.pose[6]);let voice=this.voices.get(p.id)
      if(!voice){voice={audio:new RallyAudio(100,'first-light',p.vehicleId,true),vehicle:getVehicle(p.vehicleId),speed};this.voices.set(p.id,voice)}
      // Protocol has road speed, not engine RPM or throttle. Estimate only this
      // quiet remote mix; never infer or modify any authoritative vehicle state.
      const fraction=THREE.MathUtils.clamp(speed/voice.vehicle.topSpeed,0,1)
      const rpm=900+Math.pow(fraction,.7)*(voice.vehicle.redline*.88-900)
      const acceleration=(speed-voice.speed)/audioDt
      const load=speed<.5?.05:THREE.MathUtils.clamp(.24+acceleration*.075,.06,.9)*(1-p.pose[8]*.85)
      this.audioDetails.gain=.22/(1+this.distances[i]/144)
      voice.audio.update(rpm,speed,0,0,false,load,'',0,this.audioDetails)
      voice.speed=speed
    }
    this.silent=this.voices.size===0
  }
  silence(){
    this.audioElapsed=.05
    if(this.silent)return
    for(const voice of this.voices.values())voice.audio.update(0,0,0,0,true,0,'ENGINE OFF',0,this.audioDetails)
    this.silent=true
  }
  // Scene/model cleanup remains owned by the engine; dispose only remote voices.
  dispose(){for(const voice of this.voices.values())voice.audio.dispose();this.voices.clear();this.silent=true;this.audioDisposed=true}
}
