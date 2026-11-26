import * as THREE from 'three'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {VEHICLES,tunedVehicle} from '../lib/rally/vehicles'
import {defaultAppearance} from '../lib/rally/vehicle-options'
import {vehicleBounds,presentationDistance,studioReflections} from '../lib/rally/vehicle-presentation'
import {RallyEngine,type Telemetry} from '../lib/rally/engine'
import {defaultSettings} from '../lib/rally/save'
import {STAGES} from '../lib/rally/stages'

const host=document.getElementById('stage') as HTMLDivElement
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const assert=(v:unknown,message:string)=>{if(!v)throw Error(message)}
const capture=async(name:string,renderer:THREE.WebGLRenderer)=>{
 const blob=await new Promise<Blob>(r=>renderer.domElement.toBlob(b=>r(b!)))
 await fetch('/capture/'+name+'.png',{method:'POST',body:await blob.arrayBuffer()})
}
declare global{interface Window{contentCheck:()=>Promise<unknown>}}
window.contentCheck=async()=>{
 const inspected:unknown[]=[],renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(1200,800);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true
 host.appendChild(renderer.domElement)
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1.5,.1,100),reflection=studioReflections(renderer)
 scene.background=new THREE.Color('#25343b');scene.environment=reflection.texture;scene.environmentIntensity=.45
 scene.add(new THREE.HemisphereLight('#dce9ff','#343b34',1.05))
 const key=new THREE.DirectionalLight('#ffe6cd',2.7);key.position.set(-3,6,-4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=5;key.shadow.camera.bottom=-5;key.shadow.normalBias=.015;scene.add(key)
 const rim=new THREE.DirectionalLight('#b2d5ef',1.8);rim.position.set(4,3,4);scene.add(rim)
 const floor=new THREE.Mesh(new THREE.CylinderGeometry(4.5,4.6,.08,48),new THREE.MeshStandardMaterial({color:'#47555a',roughness:.85}));floor.position.y=-.04;floor.receiveShadow=true;scene.add(floor)
 for(const v of VEHICLES){
  const model=buildCar(v,'#c94c37',false,defaultAppearance('#c94c37'));scene.add(model.car);await sleep(180)
  const bounds=vehicleBounds(model),distance=presentationDistance(bounds.size,camera.aspect,camera.fov)
  for(const [name,angle] of [['quarter',.72],['front',0],['side',Math.PI/2],['rear',Math.PI]] as const){
   camera.position.set(bounds.center.x-Math.sin(angle)*distance*Math.cos(.26),bounds.center.y+Math.sin(.26)*distance,bounds.center.z-Math.cos(angle)*distance*Math.cos(.26));camera.lookAt(bounds.center);camera.updateMatrixWorld(true)
   for(let i=0;i<8;i++){
    const p=new THREE.Vector3(i&1?1:-1,i&2?1:-1,i&4?1:-1).multiply(bounds.size).multiplyScalar(.5).add(bounds.center).project(camera)
    assert(Math.abs(p.x)<.98&&Math.abs(p.y)<.98&&p.z<1,v.id+' complete framing '+name)
   }
   renderer.render(scene,camera);await capture('model-'+v.id+'-'+name,renderer)
  }
  // Inspect the actual assembled tire/body envelope at steering lock and bump.
  model.wheels[0].rotation.y=.42;model.wheels[2].rotation.y=.42
  model.body.position.y-=model.wheelWellClearance*.7
  camera.position.set(bounds.center.x-Math.sin(.72)*distance*Math.cos(.26),bounds.center.y+Math.sin(.26)*distance,bounds.center.z-Math.cos(.72)*distance*Math.cos(.26));camera.lookAt(bounds.center)
  renderer.render(scene,camera);await capture('model-'+v.id+'-steer-bump',renderer)
  inspected.push({id:v.id,worldDimensions:bounds.size.toArray(),floor:bounds.floor,triangles:renderer.info.render.triangles,views:['quarter','front','side','rear','steer-bump']})
  scene.remove(model.car);disposeObject(model.car)
 }
 scene.environment=null;reflection.dispose();disposeObject(scene);renderer.dispose();renderer.domElement.remove()
 const drives=[]
 for(const v of VEHICLES){
  let telemetry:Telemetry|undefined
  const engine=new RallyEngine(host,{...defaultSettings,quality:'medium',muted:true,weather:'clear',timeOfDay:'noon'},t=>telemetry=t,()=>{},()=>{},{stage:STAGES[VEHICLES.indexOf(v)%STAGES.length],resume:{launchTime:7,time:0,checkpoint:0,condition:100},vehicle:tunedVehicle(v.id),appearance:defaultAppearance('#c94c37')})
  const e=engine as any
  engine.setPaused(false);engine.setInput('KeyW',true,'quality-check')
  for(let i=0;i<40&&(!telemetry||telemetry.speed<1);i++)await sleep(100)
  engine.setInput('KeyD',true,'quality-check')
  for(let i=0;i<20&&e.wheels[0].rotation.y===0;i++)await sleep(50)
  assert(e.vehicle.id===v.id,v.id+' selected model enters gameplay')
  assert(e.wheels[0].rotation.y!==0&&e.wheels[2].rotation.y!==0,v.id+' front steering pivots '+JSON.stringify({paused:e.paused,speed:e.state.speed,input:e.input.steer,steering:e.state.steering,grounded:e.state.grounded}))
  assert(e.wheels[1].rotation.y===0&&e.wheels[3].rotation.y===0,v.id+' rear axle remains aligned')
  assert(Math.abs(e.spinners[0].rotation.x)>.01,v.id+' wheel rotation about X axle')
  engine.setInput('KeyD',false,'quality-check');engine.setInput('KeyW',false,'quality-check')
  for(let i=0;i<40&&e.state.steering!==0;i++){if(e.paused)engine.setPaused(false);await sleep(50)}
  assert(e.input.steer===0&&e.state.steering===0,v.id+' steering release '+JSON.stringify({paused:e.paused,input:e.input.steer,steering:e.state.steering}))
  assert(telemetry&&telemetry.speed>.1,v.id+' real physics movement')
  e.renderer.render(e.scene,e.camera);await capture('game-'+v.id+'-chase',e.renderer)
  e.cameraRig.mode='cockpit';await sleep(180)
  assert(e.model.exterior.visible&&e.model.interior.visible,v.id+' imported opaque body and fitted cockpit retained');e.model.exterior.traverse((o:THREE.Object3D)=>{if(o instanceof THREE.Mesh)for(const m of [].concat(o.material as any) as THREE.Material[])assert(!m.transparent||m.opacity<=.5,v.id+' body materials remain opaque')})
  e.renderer.render(e.scene,e.camera);await capture('game-'+v.id+'-cockpit',e.renderer)
  drives.push({id:v.id,stage:e.stage.id,stageTimer:telemetry?.time,speed:telemetry?.speed,steering:true,wheelRotation:true,cockpit:true,calls:e.renderer.info.render.calls})
  engine.dispose();await sleep(80)
 }
 return {passed:true,inspected,drives,loaded:[],limitations:'Shared production model factory and actual RallyEngine in desktop WebGL; not physical Android device validation.'}
}
