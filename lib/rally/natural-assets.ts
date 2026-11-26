import * as THREE from 'three'
import {mergeGeometries,mergeVertices,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
const random=(n:number)=>{const f=Math.sin(n*127.1+17.7)*43758.5453;return f-Math.floor(f)}
function join(parts:THREE.BufferGeometry[]){
  const plain=parts.map(g=>g.index?g.toNonIndexed():g),result=mergeGeometries(plain)!
  for(const g of new Set([...parts,...plain]))g.dispose()
  const indexed=mergeVertices(result);result.dispose();return indexed
}
function shade(g:THREE.BufferGeometry,seed=0){
  const p=g.getAttribute('position'),colors=new Float32Array(p.count*3),c=new THREE.Color()
  for(let i=0;i<p.count;i++){const light=.76+Math.min(1,Math.max(0,p.getY(i)/8))*.22;c.setRGB(light*.93,light,light*.83);c.toArray(colors,i*3)}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));return g
}
function foliage(g:THREE.BufferGeometry){
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=.94+.075*Math.sin(x*17+y*11+z*9)+.035*Math.cos(z*23-x*13);p.setXYZ(i,x*r,y*r,z*r)}
  g.computeVertexNormals();return g
}
/** Faceted silhouettes with deliberately lighter distant geometry, one instanced draw. */
export function treeCrown(species:'pine'|'broadleaf'|'cactus',high:boolean){
  const parts:THREE.BufferGeometry[]=[]
  if(species==='cactus'){
    parts.push(new THREE.CylinderGeometry(.25,.42,5,high?9:5,1).translate(0,2.5,0),new THREE.SphereGeometry(.25,high?7:4,3).translate(0,5,0))
    for(const side of [-1,1]){parts.push(new THREE.CylinderGeometry(.16,.24,1.35,8).rotateZ(side*Math.PI/2).translate(side*.65,2.3+side*.4,0),new THREE.CylinderGeometry(.15,.20,1.8,8).translate(side*1.25,3.1+side*.4,0),new THREE.SphereGeometry(.15,high?6:4,3).translate(side*1.25,4+side*.4,0))}
  }else if(species==='broadleaf'){
    for(let i=0;i<(high?7:5);i++){const a=i*2.399,r=i===0?0:1.25,y=i===0?6.2:4.65+random(i+12)*1.1;const g=new THREE.IcosahedronGeometry(1,high?1:0);g.scale(1.5+random(i+3)*.5,1.25+random(i+9)*.45,1.4+random(i+7)*.45);g.rotateY(a);g.translate(Math.cos(a)*r,y,Math.sin(a)*r);parts.push(g)}
  }else{
    // Overlapping branch cushions create an asymmetric evergreen silhouette.
    // The low tier keeps five cushions in one instanced mesh.
    for(let i=0;i<5;i+=high?1:2){
      const radius=2.05-i*.36,a=i*2.4,g=new THREE.ConeGeometry(1,2,high?9:6,1,false)
      g.scale(radius,1.6-i*.10,radius*.88);g.rotateY(a)
      g.translate(Math.cos(a)*.18,2.55+i*1.05,Math.sin(a)*.2);parts.push(g)
    }
  }
  return shade(join(parts))
}
export function treeTrunk(){
  const parts=[new THREE.CylinderGeometry(.08,.30,6.3,7,1).translate(0,3.15,0)]
  for(let i=0;i<4;i++){const a=i*2.4,g=new THREE.CylinderGeometry(.025,.075,1.8,4);g.rotateZ(-1.1);g.translate(.65,3+i*.38,0);g.rotateY(a);parts.push(g)}
  return join(parts)
}
export function naturalRock(detail=2){
  const g=new THREE.IcosahedronGeometry(1,detail),p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=.88+.09*Math.sin(x*9+z*3)+.05*Math.sin(y*13-x*7);p.setXYZ(i,x*f,y*f+.06*Math.sin(z*9+x*4),z*f)}
  g.computeVertexNormals();const creased=toCreasedNormals(g,.9),indexed=mergeVertices(creased);creased.dispose();return indexed
}
export function grassTuft(){
  const parts:THREE.BufferGeometry[]=[]
  for(let i=0;i<9;i++){
    const h=.3+random(i+3)*.6,a=i*2.4,x=Math.cos(a)*.24,z=Math.sin(a)*.24,g=new THREE.BufferGeometry(),w=.018+random(i)*.02
    g.setAttribute('position',new THREE.Float32BufferAttribute([x-w,0,z,x+w,0,z,x+.09,h*.55,z+.02,x+.025,h,z+.04],3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,.55,0,1],2));parts.push(g)
  }
  return shade(join(parts))
}

/** Rounded scrub with a dense centre and low spreading branches, one instanced draw. */
export function shrubCluster(){
  const parts:THREE.BufferGeometry[]=[]
  for(let i=0;i<5;i++){const a=i*2.399,r=i===0?0:.42+random(i)*.25,g=foliage(new THREE.IcosahedronGeometry(1,0));g.scale(.42+random(i+3)*.2,.34+random(i+8)*.3,.4);g.translate(Math.cos(a)*r,.34+random(i+4)*.2,Math.sin(a)*r);parts.push(g)}
  return shade(join(parts),37)
}

export function foliageLOD(parent:THREE.Group,near:THREE.InstancedMesh,geometry:THREE.BufferGeometry){
  const far=new THREE.InstancedMesh(geometry,near.material,near.count)
  far.instanceMatrix=near.instanceMatrix;far.instanceColor=near.instanceColor;far.computeBoundingSphere();far.visible=false;parent.add(far)
  return {near,far}
}
