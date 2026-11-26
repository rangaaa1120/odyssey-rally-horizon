import * as THREE from 'three'
import { terrainHeight, type Stage } from './stages'
import type { CarState, Obstacle } from './physics'

export type PhotoSettings={distance:number;height:number;pan:number;fov:number;exposure:number}
export const PHOTO_DEFAULTS:PhotoSettings={distance:8,height:1.2,pan:0,fov:55,exposure:1.15}
export type LookSettings={sensitivity:number;horizontal:number;vertical:number;invertY:boolean}
export const LOOK_DEFAULTS:LookSettings={sensitivity:1,horizontal:1,vertical:1,invertY:false}

/** Presentation-only orbit. Never writes to the car or its input/physics state. */
export class OrbitCamera {
  yaw=0
  pitch=.25
  minimumDistance=4.2
  settings={...PHOTO_DEFAULTS}
  look={...LOOK_DEFAULTS}
  private target=new THREE.Vector3()
  private desired=new THREE.Vector3()
  private aim=new THREE.PerspectiveCamera()
  begin(camera:THREE.PerspectiveCamera,s:CarState){
    this.settings={...PHOTO_DEFAULTS,fov:camera.fov}
    const dx=camera.position.x-s.x,dz=camera.position.z-s.z
    this.yaw=Math.hypot(dx,dz)>2?Math.atan2(dx,dz):s.heading
    this.settings.distance=THREE.MathUtils.clamp(Math.hypot(dx,dz),this.minimumDistance,30)
    this.pitch=THREE.MathUtils.clamp(Math.atan2(camera.position.y-s.y-1.2,Math.hypot(dx,dz)),.03,1.35)
  }
  reset(s:CarState){this.yaw=s.heading;this.pitch=.25;this.settings={...PHOTO_DEFAULTS,distance:Math.max(8,this.minimumDistance)}}
  rotate(dx:number,dy:number){
    this.yaw-=dx*.005*this.look.sensitivity*this.look.horizontal
    this.pitch=THREE.MathUtils.clamp(this.pitch+dy*.005*this.look.sensitivity*this.look.vertical*(this.look.invertY?-1:1),-.18,1.4)
  }
  configure(value:Partial<PhotoSettings>){
    for(const key of Object.keys(value) as (keyof PhotoSettings)[])if(Number.isFinite(value[key]))this.settings[key]=value[key]!
    const v=this.settings
    v.distance=THREE.MathUtils.clamp(v.distance,this.minimumDistance,35)
    v.height=THREE.MathUtils.clamp(v.height,.3,8);v.pan=THREE.MathUtils.clamp(v.pan,-8,8)
    v.fov=THREE.MathUtils.clamp(v.fov,30,90);v.exposure=THREE.MathUtils.clamp(v.exposure,.4,2)
  }
  update(camera:THREE.PerspectiveCamera,s:CarState,stage:Stage,obstacles:readonly Obstacle[],dt:number){
    const v=this.settings,sin=Math.sin(this.yaw),cos=Math.cos(this.yaw)
    this.target.set(s.x+cos*v.pan,s.y+v.height,s.z-sin*v.pan)
    this.desired.set(this.target.x+sin*Math.cos(this.pitch)*v.distance,this.target.y+Math.sin(this.pitch)*v.distance,this.target.z+cos*Math.cos(this.pitch)*v.distance)
    // Raise the boom over ground/solid scenery rather than shortening it into the car.
    for(let i=1;i<=8;i++){
      const t=i/8,x=THREE.MathUtils.lerp(this.target.x,this.desired.x,t),z=THREE.MathUtils.lerp(this.target.z,this.desired.z,t)
      let floor=terrainHeight(stage,x,z)+.45
      for(const o of obstacles)if((x-o.x)**2+(z-o.z)**2<(o.radius+.4)**2)floor=Math.max(floor,o.y+o.height+.45)
      const y=THREE.MathUtils.lerp(this.target.y,this.desired.y,t)
      if(y<floor)this.desired.y+=(floor-y)/t
    }
    camera.position.lerp(this.desired,1-Math.exp(-dt*16))
    // Smoothing must not cut the chord through the vehicle on a rapid 180° drag.
    const dx=camera.position.x-s.x,dz=camera.position.z-s.z,r=Math.hypot(dx,dz)
    if(r<this.minimumDistance&&camera.position.y<s.y+3.6){const scale=this.minimumDistance/Math.max(.001,r);camera.position.x=s.x+(r>.01?dx*scale:sin*this.minimumDistance);camera.position.z=s.z+(r>.01?dz*scale:cos*this.minimumDistance)}
    camera.position.y=Math.max(camera.position.y,terrainHeight(stage,camera.position.x,camera.position.z)+.45)
    for(const o of obstacles)if((camera.position.x-o.x)**2+(camera.position.z-o.z)**2<(o.radius+.4)**2&&camera.position.y<o.y+o.height+.45)camera.position.y=o.y+o.height+.45
    this.aim.position.copy(camera.position);this.aim.lookAt(this.target)
    camera.quaternion.slerp(this.aim.quaternion,1-Math.exp(-dt*18))
    if(Math.abs(camera.fov-v.fov)>.01){camera.fov=THREE.MathUtils.lerp(camera.fov,v.fov,1-Math.exp(-dt*12));camera.updateProjectionMatrix()}
  }
}
