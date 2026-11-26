import * as THREE from 'three'
import { terrainHeight, type Stage } from './stages'
import type { CarState, Obstacle } from './physics'
import { OrbitCamera, type PhotoSettings } from './orbit-camera'
export const CAMERAS=['close','chase','far','hood','cinematic','cockpit','cockpit-wide'] as const
export type CameraMode=typeof CAMERAS[number]|'free'
export class RallyCamera {
  readonly orbit=new OrbitCamera()
  photo=false
  private returnMode:CameraMode='close'
  private photoSnapshot:{mode:CameraMode;position:THREE.Vector3;rotation:THREE.Quaternion;fov:number;yaw:number;pitch:number;settings:PhotoSettings}|null=null
  toggleFree(s:CarState){
    if(this.photo)return
    if(this.mode==='free')this.mode=this.returnMode
    else{this.returnMode=this.mode;this.orbit.begin(this.camera,s);this.mode='free'}
  }
  setPhoto(active:boolean,s:CarState){
    if(active===this.photo)return
    if(active){this.photoSnapshot={mode:this.mode,position:this.camera.position.clone(),rotation:this.camera.quaternion.clone(),fov:this.camera.fov,yaw:this.orbit.yaw,pitch:this.orbit.pitch,settings:{...this.orbit.settings}};this.orbit.begin(this.camera,s)}
    else if(this.photoSnapshot){const p=this.photoSnapshot;this.mode=p.mode;this.camera.position.copy(p.position);this.camera.quaternion.copy(p.rotation);this.camera.fov=p.fov;this.camera.updateProjectionMatrix();this.orbit.yaw=p.yaw;this.orbit.pitch=p.pitch;this.orbit.settings=p.settings;this.photoSnapshot=null}
    this.photo=active
  }
  private target=new THREE.Vector3()
  private desired=new THREE.Vector3()
  private look=new THREE.Vector3()
  private heading=0
  private clock=0
  private focus=new THREE.Vector3()
  private aim=new THREE.Object3D()
  private speed=0
  private acceleration=0
  private previousSpeed=0
  private height=0
  private jumpLift=0
  private previousPosition=new THREE.Vector3()
  private previousMode:CameraMode='close'
  constructor(private camera:THREE.PerspectiveCamera,public mode:CameraMode='close'){}
  private clearTerrain(stage:Stage,position:THREE.Vector3){
    for(let i=1;i<=8;i++){
      const t=i/8,x=this.target.x+(position.x-this.target.x)*t,z=this.target.z+(position.z-this.target.z)*t
      const floor=terrainHeight(stage,x,z)+.8,lineY=this.target.y+(position.y-this.target.y)*t
      if(lineY<floor)position.y+=(floor-lineY)/t
    }
  }
  private clearObstacles(position:THREE.Vector3,obstacles:readonly Obstacle[]){
    const dx=position.x-this.target.x,dz=position.z-this.target.z,length=dx*dx+dz*dz
    if(length<.001)return
    let limit=1
    for(const o of obstacles){
      const ox=this.target.x-o.x,oz=this.target.z-o.z,radius=o.radius+.55
      const b=ox*dx+oz*dz,c=ox*ox+oz*oz-radius*radius,discriminant=b*b-length*c
      if(discriminant<0)continue
      const enter=(-b-Math.sqrt(discriminant))/length,leave=(-b+Math.sqrt(discriminant))/length
      if(leave<0||enter>limit)continue
      const t=Math.max(0,enter),y=this.target.y+(position.y-this.target.y)*t
      if(y<o.y-.3||y>o.y+o.height+.55)continue
      if(enter<0){position.y=Math.max(position.y,o.y+o.height+.7);continue}
      limit=Math.min(limit,Math.max(.03,enter-.08/Math.sqrt(length)))
    }
    if(limit<1)position.lerpVectors(this.target,position,limit)
  }
  update(s:CarState,stage:Stage,obstacles:readonly Obstacle[],dt:number,reducedMotion:boolean,snap=false,interior?:{eye:THREE.Vector3;look:THREE.Vector3;up:THREE.Vector3}){
    dt=Math.min(Math.max(dt,0),.1)
    if(this.photo||this.mode==='free'){
      this.orbit.update(this.camera,s,stage,obstacles,dt)
      if(!this.photo){
        // Keep follow history current while driving freely around the view. Returning
        // must not ease toward a position/heading from several kilometres ago.
        this.previousPosition.set(s.x,s.y,s.z);this.previousSpeed=s.speed;this.speed=Math.abs(s.speed);this.height=s.y;this.heading=s.heading;this.previousMode='free'
        this.focus.set(s.x-Math.sin(s.heading)*9,s.y+1.1,s.z-Math.cos(s.heading)*9)
      }
      return
    }
    this.clock+=dt
    if(snap){this.speed=Math.abs(s.speed);this.previousSpeed=s.speed;this.acceleration=0;this.height=s.y;this.jumpLift=0}
    const ease=1-Math.exp(-dt*5)
    this.speed+=(Math.abs(s.speed)-this.speed)*ease
    if(dt>0)this.acceleration+=(THREE.MathUtils.clamp((s.speed-this.previousSpeed)/dt,-18,18)-this.acceleration)*(1-Math.exp(-dt*4))
    this.previousSpeed=s.speed
    this.height+=(s.y-this.height)*(1-Math.exp(-dt*(s.grounded?10:5)))
    this.jumpLift+=((s.grounded?0:.3)-this.jumpLift)*ease
    this.heading=snap?s.heading:this.heading+Math.atan2(Math.sin(s.heading-this.heading),Math.cos(s.heading-this.heading))*(1-Math.exp(-dt*9))
    const changed=this.previousMode!==this.mode;this.previousMode=this.mode
    if(interior){
      // The eye is authored inside the actual scaled cabin, not an external hood offset.
      // Carry chassis translation directly; filter only small seat/suspension movement.
      if(changed||snap)this.camera.position.copy(interior.eye)
      else {this.camera.position.x+=s.x-this.previousPosition.x;this.camera.position.y+=s.y-this.previousPosition.y;this.camera.position.z+=s.z-this.previousPosition.z;this.camera.position.lerp(interior.eye,1-Math.exp(-dt*35))}
      this.previousPosition.set(s.x,s.y,s.z)
      this.look.copy(interior.look);this.look.y+=reducedMotion?0:Math.sin(this.clock*33)*s.impact*.025-this.acceleration*.005
      this.aim.position.copy(this.camera.position);this.aim.up.copy(interior.up);this.aim.lookAt(this.look);this.aim.rotateY(Math.PI)
      this.camera.quaternion.slerp(this.aim.quaternion,changed||snap?1:1-Math.exp(-dt*30))
      const fov=(this.mode==='cockpit-wide'?78:64)+(reducedMotion?0:Math.min(3,this.speed*.07))
      if(Math.abs(this.camera.fov-fov)>.01){this.camera.fov=changed||snap?fov:THREE.MathUtils.lerp(this.camera.fov,fov,1-Math.exp(-dt*5));this.camera.updateProjectionMatrix()}
      return
    }
    this.aim.up.set(0,1,0)
    const hood=this.mode==='hood'
    const baseDistance=this.mode==='close'?5.4:this.mode==='far'?15:hood?-1.35:this.mode==='cinematic'?11:8.5
    const height=this.mode==='close'?2.35:this.mode==='far'?9.2:hood?1.7:4.2
    const distance=baseDistance+(hood||reducedMotion?0:Math.min(1.6,this.speed*.04)+this.acceleration*.035)
    const side=this.mode==='cinematic'?3+(reducedMotion?0:Math.sin(this.clock*.2)*1.2):0,sin=Math.sin(this.heading),cos=Math.cos(this.heading)
    this.target.set(s.x,s.y+1.25,s.z)
    this.desired.set(s.x+sin*distance+cos*side,(hood?s.y:this.height)+height+(reducedMotion?0:this.jumpLift-this.acceleration*.007),s.z+cos*distance-sin*side)
    if(!hood){
      this.clearTerrain(stage,this.desired)
      this.clearObstacles(this.desired,obstacles)
    }
    if(hood&&!snap)this.camera.position.addScaledVector(this.previousPosition.set(s.x-this.previousPosition.x,s.y-this.previousPosition.y,s.z-this.previousPosition.z),1)
    this.previousPosition.set(s.x,s.y,s.z)
    if(snap)this.camera.position.copy(this.desired)
    else this.camera.position.lerp(this.desired,1-Math.exp(-dt*(hood?22:9)))
    // Validate the actual interpolated boom too, not only its intended destination.
    if(!hood){this.clearTerrain(stage,this.camera.position);this.clearObstacles(this.camera.position,obstacles)}
    this.camera.position.y=Math.max(this.camera.position.y,terrainHeight(stage,this.camera.position.x,this.camera.position.z)+.8)
    const shake=reducedMotion?0:s.impact*.08
    const ahead=this.mode==='far'?11+Math.min(8,this.speed*.2):9+Math.min(5,this.speed*.12),lookX=s.x-sin*ahead+s.vx*.1,lookZ=s.z-cos*ahead+s.vz*.1
    const slopeAim=hood?0:THREE.MathUtils.clamp(terrainHeight(stage,lookX,lookZ)-s.y,-2.5,3)*.55
    this.look.set(lookX+Math.sin(this.clock*41)*shake,(hood?s.y:this.height)+(hood?1.5:1.1)+slopeAim+Math.sin(this.clock*33)*shake*.6,lookZ)
    if(snap)this.focus.copy(this.look);else this.focus.lerp(this.look,1-Math.exp(-dt*(hood?22:12)))
    this.aim.position.copy(this.camera.position);this.aim.lookAt(this.focus)
    // A camera looks along -Z, whereas Object3D.lookAt faces +Z.
    this.aim.rotateY(Math.PI)
    this.camera.quaternion.slerp(this.aim.quaternion,snap?1:1-Math.exp(-dt*(hood?25:14)))
    const fov=(hood?70:this.mode==='close'?60:62)+(reducedMotion?0:Math.min(6,this.speed*.14))
    if(Math.abs(this.camera.fov-fov)>.01){this.camera.fov=snap?fov:THREE.MathUtils.lerp(this.camera.fov,fov,1-Math.exp(-dt*3));this.camera.updateProjectionMatrix()}
  }
}
