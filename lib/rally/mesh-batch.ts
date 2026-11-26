import * as THREE from 'three'
import {mergeGeometries,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'

// Batch only rigid, opaque siblings with identical render state. Animated transforms,
// transparent surfaces and material identity stay separate. Runs once during model creation.
export function batchRigidMeshes(parent:THREE.Object3D, moving:ReadonlySet<THREE.Object3D>=new Set()){
 const buckets=new Map<string,THREE.Mesh[]>()
 for(const child of parent.children){
  if(!(child instanceof THREE.Mesh)||Array.isArray(child.material)||child.material.transparent||!child.visible||moving.has(child)||child.children.length)continue
  if(!child.geometry.getAttribute('position')?.count)continue
  const key=[child.material.uuid,child.castShadow,child.receiveShadow,child.renderOrder,child.layers.mask,child.name].join('|')
  const bucket=buckets.get(key);if(bucket)bucket.push(child);else buckets.set(key,[child])
 }
 const retired=new Set<THREE.BufferGeometry>()
 for(const meshes of buckets.values()){
  if(meshes.length<2)continue
  const parts=meshes.map(mesh=>{
   mesh.updateMatrix()
   const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone()
   g.applyMatrix4(mesh.matrix)
   if(!g.getAttribute('normal'))g.computeVertexNormals()
   if(!g.getAttribute('uv'))g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count*2),2))
   return g
  })
  const geometry=mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  if(!geometry)continue
  const first=meshes[0],batch=new THREE.Mesh(geometry,first.material)
  if(!Array.isArray(first.material)&&first.material.userData.paintRole)toCreasedNormals(geometry,Math.PI*.29)
  batch.name=first.name||'rigid-batch';batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow
  batch.renderOrder=first.renderOrder;batch.layers.mask=first.layers.mask
  geometry.computeBoundingSphere()
  for(const mesh of meshes){parent.remove(mesh);retired.add(mesh.geometry)}
  parent.add(batch)
 }
 // Keep geometries still used by an unbatched sibling.
 parent.traverse(o=>{if(o instanceof THREE.Mesh)retired.delete(o.geometry)})
 retired.forEach(g=>g.dispose())
}

