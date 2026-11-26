import * as THREE from 'three'
import {batchRigidMeshes} from './mesh-batch'
/** Original gabled masonry house, assembled at the existing village footprint. */
export function villageHouse(wall:THREE.Material,roof:THREE.Material,glass:THREE.Material,variant:number){
  const group=new THREE.Group(),trim=new THREE.MeshStandardMaterial({color:variant%2?'#796c55':'#b4aa91',roughness:.86}),stone=new THREE.MeshStandardMaterial({color:'#77776d',roughness:1})
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,material:THREE.Material)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m}
  box(7.1,.45,6.1,0,.22,0,stone);box(7,3.8,6,0,2.25,0,wall)
  const g=new THREE.BufferGeometry(),p=[-3.9,4.12,-3.4,0,5.95,-3.4,3.9,4.12,-3.4,-3.9,4.12,3.4,0,5.95,3.4,3.9,4.12,3.4]
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,.5,1,1,0,0,2,.5,3,1,2],2));g.setIndex([0,3,1,3,4,1,1,4,2,4,5,2,0,1,2,3,5,4]);g.computeVertexNormals();const r=new THREE.Mesh(g,roof);r.castShadow=true;r.receiveShadow=true;group.add(r)
  for(const side of [-1,1]){box(.11,.15,6.85,side*3.85,4.12,0,trim);box(.085,3.95,.085,side*3.5,2.2,3.04,trim)}
  box(.1,.15,6.9,0,5.93,0,roof);box(.6,1.2,.65,1.8,5.38,-1.2,wall);box(.74,.12,.79,1.8,6.0,-1.2,stone)
  box(1.45,2.4,.09,0,1.62,3.055,trim);box(1.8,.18,.75,0,.43,3.25,stone);box(1.8,.18,.25,0,2.85,3.13,stone)
  for(const side of [-1,1])for(const rear of [-1,1]){
    const x=side*2.15,z=rear*3.06
    box(1.35,1.35,.08,x,2.55,z,glass)
    for(const edge of [-1,1]){box(.1,1.5,.12,x+edge*.7,2.55,z+rear*.035,trim);box(1.5,.1,.12,x,2.55+edge*.72,z+rear*.035,trim)}
    box(.07,1.35,.12,x,2.55,z+rear*.06,trim);box(1.35,.07,.12,x,2.55,z+rear*.06,trim);box(1.6,.12,.24,x,1.8,z,stone)
  }
  batchRigidMeshes(group);return group
}
