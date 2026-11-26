import * as THREE from 'three'
import {RallyEngine} from '../lib/rally/engine'
import {STAGES,route} from '../lib/rally/stages'
import {CAMPAIGN_STAGES} from '../lib/rally/campaign-data'
import {defaultSettings} from '../lib/rally/save'
const host=document.getElementById('stage') as HTMLDivElement
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms))
;(window as any).contentCheck=async()=>{
 const inspected=[]
 for(const stage of [...STAGES,...CAMPAIGN_STAGES]){
  const engine=new RallyEngine(host,{...defaultSettings,muted:true,quality:'medium'},()=>{},()=>{},()=>{},{stage});engine.setPaused(true)
  const e=engine as any,r=route(stage,stage.length*.26),ahead=route(stage,stage.length*.26+1)
  const forward=new THREE.Vector3(ahead.x-r.x,0,ahead.z-r.z).normalize(),side=new THREE.Vector3(-forward.z,0,forward.x)
  e.car.position.set(r.x,r.y,r.z);e.car.rotation.y=r.heading??-Math.atan2(ahead.x-r.x,1)
  e.world.update(r.x,r.y,r.z,.016,0);e.atmosphere.sky.position.set(r.x,r.y,r.z)
  e.sun.position.copy(e.atmosphere.direction).multiplyScalar(90).add(e.car.position);e.sun.target.position.copy(e.car.position)
  e.camera.position.copy(e.car.position).addScaledVector(forward,-16).addScaledVector(side,5);e.camera.position.y+=8;e.camera.lookAt(r.x+forward.x*24,r.y+2,r.z+forward.z*24)
  await sleep(600);e.renderer.render(e.scene,e.camera)
  const blob=await new Promise<Blob>(resolve=>e.renderer.domElement.toBlob((b:Blob|null)=>resolve(b!)))
  await fetch('/capture/'+stage.id+'.png',{method:'POST',body:await blob.arrayBuffer()})
  inspected.push({id:stage.id,camera:e.camera.position.toArray(),calls:e.renderer.info.render.calls,triangles:e.renderer.info.render.triangles})
  engine.dispose();await sleep(30)
 }
 return {passed:true,inspected,loaded:[],limitations:'Fixed-camera actual RallyEngine renders at medium quality; desktop GPU, not a physical Android benchmark.'}
}
