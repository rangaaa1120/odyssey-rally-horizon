import * as THREE from 'three'
import type { Vehicle } from './vehicles'
import type { CarState } from './physics'
import {buildImportedVehicle} from './imported-vehicles'
import { carFinish } from './car-finish'
import type { Appearance } from './vehicle-options'
import { buildCockpit } from './cockpit'
import { batchRigidMeshes } from './mesh-batch'
import {vehicleDimensions} from './vehicle-dimensions'
import {surfaceTextures,type SurfaceKind} from './surface-materials'
import {applyPolyforkVisual} from './polyfork-visual'

// Render-only suspension. Never writes to the driving simulation.
export class VehicleMotion {
  readonly offset=new THREE.Vector3()
  private velocity=new THREE.Vector3()
  private target=new THREE.Vector3()
  private lastSpeed=0
  private lastHeading=0
  private lastVertical=0
  private lastImpact=0
  private grounded=true
  acceleration=0
  lateral=0
  yawRate=0
  update(s:CarState,dt:number,suspension:number,snap=false){
    if(snap){this.offset.setScalar(0);this.velocity.setScalar(0);this.acceleration=0;this.lateral=0;this.yawRate=0;this.lastSpeed=s.speed;this.lastHeading=s.heading;this.lastVertical=s.vy;this.lastImpact=s.impact;this.grounded=s.grounded;return}
    if(dt<=0)return
    dt=Math.min(dt,.1)
    const ease=1-Math.exp(-dt*8)
    this.acceleration+=(THREE.MathUtils.clamp((s.speed-this.lastSpeed)/dt,-24,24)-this.acceleration)*ease
    this.yawRate=THREE.MathUtils.clamp(Math.atan2(Math.sin(s.heading-this.lastHeading),Math.cos(s.heading-this.lastHeading))/dt,-2,2)
    this.lateral+=(THREE.MathUtils.clamp(this.yawRate*s.speed,-16,16)-this.lateral)*ease
    if(s.grounded&&!this.grounded)this.velocity.y-=Math.min(1.5,Math.max(0,-this.lastVertical)*.14)
    const impact=Math.max(0,s.impact-this.lastImpact)
    this.velocity.y-=impact*.6;this.velocity.x-=impact*.14
    this.target.set(s.grounded?this.acceleration*.003:0,s.grounded?-.025*s.impact:.04,s.grounded?-this.lateral*.003:0)
    // Analytic critically damped spring: stable at 30/60/120 fps, no frame allocations.
    const omega=13/Math.sqrt(suspension),decay=Math.exp(-omega*dt)
    for(let axis=0;axis<3;axis++){
      const target=this.target.getComponent(axis),error=this.offset.getComponent(axis)-target,velocity=this.velocity.getComponent(axis),j=velocity+omega*error
      this.offset.setComponent(axis,target+(error+j*dt)*decay)
      this.velocity.setComponent(axis,(velocity-omega*j*dt)*decay)
    }
    this.lastSpeed=s.speed;this.lastHeading=s.heading;this.lastVertical=s.vy;this.lastImpact=s.impact;this.grounded=s.grounded
  }
}
export function buildCar(vehicle:Vehicle,color:string,heritage=false,appearance?:Appearance){
  if(appearance)color='#d63d30' // Stable authored paint slot, independent of user-picked trim/glass colors.
  const car=new THREE.Group(),body=new THREE.Group()
  car.add(body)
  const fallbackVisual=new THREE.Group(),polyforkVisual=new THREE.Group(),exterior=new THREE.Group(),interior=new THREE.Group()
  fallbackVisual.name=`procedural-fallback:${vehicle.id}`;polyforkVisual.name=`active-polyfork-visual:${vehicle.id}`
  fallbackVisual.add(exterior,interior);body.add(fallbackVisual,polyforkVisual);interior.visible=true;polyforkVisual.visible=false
  const materials=new Map<string,THREE.MeshStandardMaterial>()
  const finishes=new Map<SurfaceKind,ReturnType<typeof surfaceTextures>>()
  const finish=(kind:SurfaceKind)=>{if(!finishes.has(kind))finishes.set(kind,surfaceTextures(kind,32,'low'));return finishes.get(kind)!}
  const material=(shade:string)=>{
    if(!materials.has(shade)){
      const glass=shade==='#26383b',paint=shade===color,metal=['#c6c9bd','#a6adb0','#8a9294'].includes(shade),rubber=['#171b1d','#24292a','#303637'].includes(shade)
      const maps=paint?finish('paint'):rubber?finish('rubber'):{}
      const options={color:glass?'#526e76':shade,...maps,bumpScale:paint?.0005:.001,roughness:paint?.43:glass?.25:metal?.44:.84,metalness:paint?.12:metal?.68:0,transparent:glass,opacity:glass?.48:1,depthWrite:!glass,envMapIntensity:glass?.3:paint?.7:.35,side:glass?THREE.DoubleSide:THREE.FrontSide}
      materials.set(shade,paint?new THREE.MeshPhysicalMaterial({...options,clearcoat:.48,clearcoatRoughness:.27}):new THREE.MeshStandardMaterial(options))
      if(glass)materials.get(shade)!.forceSinglePass=true
      if(paint){
        const m=materials.get(shade)!,dirt={value:heritage?.3:.025};m.userData.dirtUniform=dirt
        m.onBeforeCompile=shader=>{
          shader.uniforms.rallyDirt=dirt
          shader.vertexShader='varying vec3 vBodyPoint;\n'+shader.vertexShader
          shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBodyPoint=position;')
          shader.fragmentShader='varying vec3 vBodyPoint; uniform float rallyDirt;\n'+shader.fragmentShader
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat speck=fract(sin(dot(floor(vBodyPoint.xz*105.),vec2(12.9898,78.233)))*43758.5453); float mudMask=rallyDirt*(1.-smoothstep(.35,1.1,vBodyPoint.y))*(.35+.65*step(.46,speck)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.15,.095),mudMask);')
          shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.92,mudMask);')
        }
      }
    }
    return materials.get(shade)!
  }
  const brakeMaterial=new THREE.MeshStandardMaterial({color:'#c62a1e',emissive:'#ff311b',emissiveIntensity:.3,roughness:.4})
  materials.set('brake',brakeMaterial)
  const dimensions=vehicleDimensions(vehicle)
  material(color).userData.paintRole='primary'
  const imported=buildImportedVehicle(vehicle,exterior,car,material(color),brakeMaterial)
  const {shell,wheels,spinners,glassBounds}=imported
  const applyFinish=carFinish(vehicle.id,exterior,spinners,color,appearance,shell)
  batchRigidMeshes(exterior)
  spinners.forEach(spinner=>batchRigidMeshes(spinner))
  let authoredWheels=!appearance||(appearance.wheelStyle==='rally'&&appearance.wheelColor==='#c6c9bd')
  const syncWheels=()=>{
    for(const spinner of spinners){
      const authored=spinner.getObjectByName('authored-wheel')
      if(authored)for(const child of spinner.children)child.visible=(child===authored)===authoredWheels
    }
  }
  const setAppearance=(value:Appearance)=>{
    applyFinish(value)
    authoredWheels=value.wheelStyle==='rally'&&value.wheelColor==='#c6c9bd'
    syncWheels()
  }
  car.userData.disposeVehicleVisual=applyPolyforkVisual(vehicle,fallbackVisual,polyforkVisual,spinners,syncWheels)
  body.position.y=vehicle.rideHeight??0
  const cockpit=buildCockpit(interior,vehicle,shell.family,appearance?.paint??color,true)
  const {steeringWheel,needles,driverSeat,wideSeat}=cockpit
  // Fit the existing opaque cockpit to measured imported glass, independently
  // of exterior width, wheelbase and suspension transforms.
  const cabinWidth=Math.min(dimensions.halfTrack*.87,shell.roofWidth)
  const cabinTop=glassBounds.max.y-.035,cabinFloor=Math.max(.18,glassBounds.min.y-.48)
  interior.scale.set(cabinWidth/.88,(cabinTop-cabinFloor)/1.44,(shell.glassRear-shell.glassFront)/2.62)
  interior.position.set(0,cabinFloor-.35*interior.scale.y,shell.glassFront+.87*interior.scale.z)
  const dirtUniform=material(color).userData.dirtUniform as {value:number}|undefined
  const updateDirt=(distance:number,surface:string,rain:boolean)=>{if(dirtUniform)dirtUniform.value=THREE.MathUtils.clamp(dirtUniform.value+Math.abs(distance)*(surface==='mud'?.0006:surface==='tarmac'?-.000018:.00012)*(rain?.8:1),.025,.82)}
  const showCockpit=(inside:boolean)=>{
    const parent=inside?body:fallbackVisual
    if(interior.parent!==parent)parent.add(interior)
  }
  return {showCockpit,setAppearance,updateDirt,car,body,wheels,spinners,wheelRadius:dimensions.radiusWorld,wheelWellClearance:(shell.family==='prototype'?.06:.085)*dimensions.y,brakeMaterial,exterior,interior,steeringWheel,needles,driverSeat,wideSeat,updateCockpit:cockpit.update}
}
export function disposeObject(root:THREE.Object3D){
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>()
  const cleanups:(()=>void)[]=[]
  root.traverse(object=>{const cleanup=object.userData.disposeVehicleVisual;if(typeof cleanup==='function'){delete object.userData.disposeVehicleVisual;cleanups.push(cleanup)}})
  for(const cleanup of cleanups)cleanup()
  root.traverse(object=>{if(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.LineSegments){geometries.add(object.geometry);for(const m of Array.isArray(object.material)?object.material:[object.material])materials.add(m)};if(object instanceof THREE.InstancedMesh)object.dispose()})
  geometries.forEach(g=>g.dispose());materials.forEach(m=>{for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose()});textures.forEach(t=>t.dispose())
}
