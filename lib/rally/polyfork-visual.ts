import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehicleDimensions} from './vehicle-dimensions'
import type {Vehicle} from './vehicles'

// Visual-only replacements. IDs, physics pivots and save data remain untouched.
const models:Record<string,string>={
 'swift-02':'compact-hatchback-386417','apex-04':'model-of-a-gt3-32b70d',
 'terra-4x':'family-crossover-suv-42027f','strada-hf':'hatchback-80s-e95554',
 'auron-qr':'boxy-sedan-70s-7d55f7','kairo-gt':'wedge-coupe-80s-9f8b5e',
 'overland-80':'scout-jeep-c02efe','ridgeback-x':'ranger-pickup-truck-97057d',
 'vortex-xr':'station-wagon-70s-11d67b','titan-grx':'muscle-car-60s-524d46',
}
const loader=new GLTFLoader(),cache=new Map<string,Promise<THREE.Group>>()
function source(id:string){let promise=cache.get(id);if(!promise){promise=loader.loadAsync(`/vehicles/polyfork/${id}.glb`).then(g=>g.scene);cache.set(id,promise);void promise.catch(()=>{if(cache.get(id)===promise)cache.delete(id)})}return promise}
function cloneAssetMaterial(material:THREE.Material,textures:Map<THREE.Texture,THREE.Texture>){
 const copy=material.clone() as THREE.Material&Record<string,unknown>
 for(const key of Object.keys(copy)){const value=copy[key];if(value instanceof THREE.Texture){let texture=textures.get(value);if(!texture){texture=value.clone();textures.set(value,texture)}copy[key]=texture}}
 return copy
}
function disposeOwnedModel(root:THREE.Object3D){
 const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>()
 root.traverse(o=>{if(!(o instanceof THREE.Mesh))return;geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)})
 geometries.forEach(g=>g.dispose());materials.forEach(m=>{for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose()});textures.forEach(t=>t.dispose())
}
export function applyPolyforkVisual(v:Vehicle,fallback:THREE.Group,activeVisual:THREE.Group,spinners:THREE.Group[],syncWheels:()=>void){const id=models[v.id];if(!id||typeof window==='undefined')return()=>{}
 let current=true
 source(id).then(original=>{
  if(!current)return
  const root=original.clone(true),textures=new Map<THREE.Texture,THREE.Texture>()
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>cloneAssetMaterial(m,textures)):cloneAssetMaterial(o.material,textures);o.castShadow=true;o.receiveShadow=true}})
  root.updateMatrixWorld(true)
  const nodes=['fl','fr','rl','rr'].map(side=>root.getObjectByName('wheel-'+side))
  if(!nodes.every((node):node is THREE.Object3D=>!!node)){disposeOwnedModel(root);throw Error(id+' has incomplete wheel nodes')}
  const axles=nodes.map(node=>node.getWorldPosition(new THREE.Vector3()))
  const [fl,fr,rl,rr] = axles
  const dimensions = vehicleDimensions(v)
  const track = Math.abs(fl.x-fr.x)
  const length = Math.abs(fl.z+fr.z-rl.z-rr.z)/2
  if (track < .1 || length < .1) {disposeOwnedModel(root);throw Error(id+' has invalid axle spacing')}
  const sx = dimensions.halfTrack*2/track, sz = v.wheelbase/length
  const sy = Math.sqrt(sx*sz)
  const center = fl.clone().add(fr).add(rl).add(rr).multiplyScalar(.25)
  // Normalize each authored tire uniformly about its own axle. Its parent supplies
  // steering, suspension travel and spin in game space, independently of body scale.
  const wheelFits=nodes.map((node,i)=>{
    const bounds=new THREE.Box3().setFromObject(node,true)
    const radius=(bounds.max.y-bounds.min.y)/2
    if(!Number.isFinite(radius)||radius<.05){disposeOwnedModel(root);throw Error(id+' has an invalid tire')}
    const p=axles[i],k=dimensions.radiusWorld/radius
    const transform=new THREE.Matrix4().makeScale(k,k,k).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-p.x,-p.y,-p.z)).multiply(node.matrixWorld)
    return {node,transform,slot:(p.x>center.x?0:2)+(i>=2?1:0)}
  })
  for(const {node,transform,slot} of wheelFits){
    node.matrixAutoUpdate=false;node.matrix.copy(transform);node.name='authored-wheel'
    spinners[slot].add(node)
  }
  syncWheels()
  root.scale.set(sx,sy,sz)
  root.rotation.y=Math.PI
  root.position.set(center.x*sx,dimensions.radiusWorld-center.y*sy-(v.rideHeight??0),center.z*sz)
  root.name=`polyfork:${id}`
  if(!current){disposeOwnedModel(root);return}
  for(const old of [...activeVisual.children]){activeVisual.remove(old);disposeOwnedModel(old)}
  activeVisual.add(root);activeVisual.visible=true;fallback.visible=false
  root.updateWorldMatrix(true,true);activeVisual.parent?.updateWorldMatrix(true,true)
 }).catch(error=>{if(!current)return;activeVisual.visible=false;fallback.visible=true;console.warn(`[ODYSSEY] Polyfork visual ${id} unavailable; keeping procedural fallback`,error)})
 return()=>{current=false}
}
export const polyforkModelIds=Object.freeze({...models})
