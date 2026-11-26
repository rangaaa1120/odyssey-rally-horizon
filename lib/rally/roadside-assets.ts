import * as THREE from 'three'
import {batchRigidMeshes} from './mesh-batch'
import {worldSurfaces} from './surface-materials'
import {villageHouse} from './village-house'

export type RoadsideAsset='fallen-pine'|'log-stack'|'fence'|'power-pole'|'cabin'|'garage'|'ruin'|'beacon'|'overlook'|'rally-shelter'
export type AssetCollider={x:number;z:number;radius:number;height:number}
/** Metres, Y up, front -Z. All components attach to a common ground-level origin.
 * Templates are built once per world; clones share geometry/materials. */
export function roadsideLibrary(surfaces:ReturnType<typeof worldSurfaces>){
 const wood=surfaces.material('wood','#b3a384'),bark=surfaces.material('bark','#75634e'),concrete=surfaces.material('concrete','#b3b09b'),stone=surfaces.material('rock','#959580'),metal=surfaces.material('metal','#7b8584'),dark=surfaces.material('wood','#425050'),red=surfaces.material('metal','#9e5947')
 const glass=new THREE.MeshStandardMaterial({color:'#759296',roughness:.24,metalness:.25,envMapIntensity:.7}),lamp=new THREE.MeshStandardMaterial({color:'#eed49b',emissive:'#f1ce7c',emissiveIntensity:.65})
 const templates=new Map<RoadsideAsset,THREE.Group>()
 function create(kind:RoadsideAsset){
  const g=new THREE.Group();g.name=kind;const colliders:AssetCollider[]=[];g.userData.colliders=colliders
  const mesh=(geometry:THREE.BufferGeometry,material:THREE.Material,x:number,y:number,z:number)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m}
  const box=(w:number,h:number,d:number,mat:THREE.Material,x:number,y:number,z:number)=>mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z)
  const beam=(a:THREE.Vector3,b:THREE.Vector3,r:number,mat:THREE.Material,sides=8)=>{const m=mesh(new THREE.CylinderGeometry(r*.85,r,a.distanceTo(b),sides),mat,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.sub(a).normalize());return m}
  const solid=(x:number,z:number,radius:number,height:number)=>colliders.push({x,z,radius,height})
  const log=(x:number,y:number,z:number,length:number,radius:number)=>{
   mesh(new THREE.CylinderGeometry(radius*.92,radius,length,10),bark,x,y,z).rotation.z=Math.PI/2
   for(const side of [-1,1]){const cap=mesh(new THREE.CircleGeometry(radius*.91,10),wood,x+side*(length/2+.004),y,z);cap.rotation.y=side*Math.PI/2;const ring=mesh(new THREE.RingGeometry(radius*.48,radius*.53,10),bark,x+side*(length/2+.006),y,z);ring.rotation.y=side*Math.PI/2}
  }
  if(kind==='fallen-pine'){
   log(0,.4,0,6,.4);for(let i=0;i<5;i++){const x=-2+i;beam(new THREE.Vector3(x,.47,0),new THREE.Vector3(x+.4,.7,(i%2?1:-1)*(.8+i*.08)),.07,bark,6)}
   for(const x of [-2,0,2])solid(x,0,.65,1)
  }else if(kind==='log-stack'){
   for(const y of [0,1])for(let i=0;i<3-y;i++)log(0,.32+y*.55,(i-(2-y)/2)*.65,4.2,.32)
   solid(0,0,2.4,1.4)
  }else if(kind==='fence'){
   for(const x of [-3,0,3]){box(.17,1.5,.18,wood,x,.65,0);solid(x,0,.13,1.5)}
   for(const y of [.45,1.05])box(6.2,.16,.13,wood,0,y,0)
  }else if(kind==='power-pole'){
   beam(new THREE.Vector3(0,-.4,0),new THREE.Vector3(0,8,0),.17,bark);box(2.5,.16,.18,wood,0,7.3,0)
   for(const x of [-.95,0,.95]){box(.14,.28,.14,concrete,x,7.5,0);box(.1,.08,.24,metal,x,7.65,0)}solid(0,0,.2,8)
  }else if(kind==='cabin'){
   const house=villageHouse(wood,dark,glass,1);house.scale.set(.8,.82,.8);g.add(house);solid(0,0,3.8,5)
   box(4,.23,1.9,wood,0,.1,-3.2);for(const x of [-1.8,1.8])box(.14,2.6,.14,wood,x,1.3,-3.8)
   const awning=box(4.4,.15,2.1,red,0,2.7,-3.2);awning.rotation.x=.12
  }else if(kind==='garage'){
   // Stepped masonry workshop with an attached lean-to and two recessed roller doors.
   box(11,.3,8,concrete,0,.05,0);box(11,3.6,.32,concrete,0,1.9,3.8)
   for(const x of [-5.3,5.3])box(.35,3.6,7.6,concrete,x,1.9,0)
   for(const x of [-5.3,0,5.3])box(.4,3.6,.4,concrete,x,1.9,-3.8)
   box(11,.8,.32,concrete,0,3.4,-3.8)
   for(const x of [-2.6,2.6]){box(4.8,2.8,.16,dark,x,1.5,-3.64);for(let i=0;i<12;i++)box(4.7,.035,.025,metal,x,.3+i*.21,-3.74);box(.35,.09,.09,metal,x,.8,-3.79)}
   const roof=box(11.8,.2,8.6,red,0,3.9,0);roof.rotation.x=.045
   box(3,.7,.12,wood,0,3.2,-4.03);for(const x of [-4.6,4.6])box(.45,.15,.35,lamp,x,3.3,-4)
   box(2.8,2.4,5,wood,6.5,1.2,.6);box(3.3,.15,5.5,metal,6.5,2.5,.6)
   solid(-2.7,0,4.2,4);solid(2.7,0,4.2,4);solid(6.6,.6,2.5,2.7)
  }else if(kind==='ruin'){
   box(8,.2,6,stone,0,.05,0);box(8,2.2,.65,stone,0,1.1,2.7)
   for(const x of [-3.6,3.6]){box(.65,2.6,5.6,stone,x,1.3,0);box(.85,.3,.9,concrete,x,2.7,-2.5);solid(x,0,2.7,3)}
   for(const x of [-2,2]){box(1.1,2.5,.7,stone,x,1.25,-2.5);solid(x,-2.5,.7,2.7)}
   box(5.4,.5,.85,stone,0,2.7,-2.5);solid(0,2.7,3,2.5)
   for(let i=0;i<5;i++){const b=box(.55,.35,.65,stone,-2.8+i*1.3,.2,-3.5-(i%2));b.rotation.y=i*.71}
  }else if(kind==='beacon'){
   mesh(new THREE.CylinderGeometry(1.5,2.4,10,8),concrete,0,5,0);box(1,2,.16,dark,0,1,-2.28)
   mesh(new THREE.CylinderGeometry(2.3,2.3,.25,8),metal,0,10,0);mesh(new THREE.CylinderGeometry(1.4,1.4,1.9,8),glass,0,11,0)
   mesh(new THREE.ConeGeometry(2.1,1.1,8),red,0,12.3,0);mesh(new THREE.CylinderGeometry(.6,.6,.7,8),lamp,0,11,0)
   for(let i=0;i<8;i++){const a=i*Math.PI/4;box(.11,2.2,.11,metal,Math.sin(a)*1.45,11,Math.cos(a)*1.45)}solid(0,0,2.4,13)
  }else if(kind==='overlook'){
   box(6,.25,4,wood,0,.2,0);for(const x of [-2.8,2.8])for(const z of [-1.8,1.8])box(.18,1.6,.18,wood,x,.65,z)
   for(const x of [-2.8,2.8])box(.12,.15,4,wood,x,1.35,0);box(5.7,.15,.12,wood,0,1.35,1.8)
   box(2.6,.14,.55,wood,0,.65,1.1);for(const x of [-1,1])box(.15,.65,.4,metal,x,.32,1.1)
   // Deck stays outside the driving route; collider prevents driving through its rails.
   solid(0,0,3.3,1.5)
  }else{
   for(const x of [-1.8,1.8])for(const z of [-1.3,1.3])box(.16,2.7,.16,wood,x,1.35,z)
   const roof=box(4.4,.18,3.6,red,0,2.85,0);roof.rotation.x=.08
   box(3.6,.9,.15,wood,0,1,-1.3);box(2.6,.12,.7,wood,0,.9,0)
   for(const x of [-1.8,1.8])solid(x,0,.3,2.9)
  }
  // Flatten immutable child groups before batching; typically 3–8 draws per asset.
  g.updateMatrixWorld(true)
  const nested:THREE.Mesh[]=[];g.traverse(o=>{if(o instanceof THREE.Mesh&&o.parent!==g)nested.push(o)})
  for(const m of nested){m.applyMatrix4(m.parent!.matrixWorld);g.add(m)}
  for(const child of [...g.children])if(child instanceof THREE.Group)g.remove(child)
  batchRigidMeshes(g);templates.set(kind,g);return g
 }
 const template=(kind:RoadsideAsset)=>templates.get(kind)??create(kind)
 return {template,templates,materials:[wood,bark,concrete,stone,metal,dark,red,glass,lamp]}
}
