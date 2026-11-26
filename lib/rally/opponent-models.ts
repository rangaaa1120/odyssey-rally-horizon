import * as THREE from 'three'
import { buildCar, disposeObject } from './car-model'
import { getVehicle } from './vehicles'
import type { RallyRace } from './rally-ai'
import type { CarState } from './physics'

// Exterior-only, distance-culled opponents; no extra audio, shadows or particle systems.
export class OpponentModels {
  private models=['swift-02','auron-qr','kairo-gt','atlas-x4'].map((id,i)=>{
    const m=buildCar(getVehicle(id),['#d3b566','#c7d7da','#648e8a','#b94c3d'][i])
    m.interior.removeFromParent();disposeObject(m.interior)
    m.car.visible=false;m.car.traverse(o=>{o.castShadow=false})
    return m
  })
  constructor(scene:THREE.Scene){this.models.forEach(m=>scene.add(m.car))}
  update(race:RallyRace,player:CarState,dt:number,range:number,camera:THREE.Vector3){
    const ease=1-Math.exp(-dt*24)
    race.racers.forEach((r,i)=>{
      const m=this.models[i],s=r.state
      const cameraDistance=(s.x-camera.x)**2+(s.y+1-camera.y)**2+(s.z-camera.z)**2
      const visible=(s.x-player.x)**2+(s.z-player.z)**2<range*range&&cameraDistance>4.2**2&&r.finish===null
      const snap=!m.car.visible||dt===0;m.car.visible=visible
      if(!visible)return
      const a=snap?1:ease
      m.car.position.x+=(s.x-m.car.position.x)*a;m.car.position.y+=(s.y-m.car.position.y)*a;m.car.position.z+=(s.z-m.car.position.z)*a
      m.car.rotation.order='YXZ';m.car.rotation.y+=Math.atan2(Math.sin(s.heading-m.car.rotation.y),Math.cos(s.heading-m.car.rotation.y))*a
      m.car.rotation.x+=(-s.pitch-m.car.rotation.x)*a;m.car.rotation.z+=(s.roll-m.car.rotation.z)*a
      m.brakeMaterial.emissiveIntensity=s.brake>.15?2.5:.3
      m.wheels.forEach((w,j)=>{w.rotation.y=j%2===0?-s.steering*.42:0;m.spinners[j].rotation.x-=s.speed*dt/m.wheelRadius})
    })
  }
}
