import * as THREE from 'three'

type Point=readonly [number,number]

// Small authored closed profiles, built only when a car is created. Extrusion keeps
// the harness apertures genuinely open and gives upholstery a bevelled edge.
export function cockpitProfile(points:readonly Point[],depth:number,holes:readonly (readonly Point[])[]=[],bevel=.008){
  const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)))
  for(const hole of holes)shape.holes.push(new THREE.Path(hole.map(([x,y])=>new THREE.Vector2(x,y))))
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:bevel>0,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:1})
  return geometry
}

// Chamfered cross-sections for cushions / gaiters, not a scaled primitive box.
export function cockpitLoft(rings:readonly (readonly [z:number,width:number,bottom:number,top:number])[]){
  const vertices:number[]=[],indices:number[]=[]
  for(const [z,w,b,t] of rings){
    const c=Math.min(.025,w*.2,(t-b)*.25)
    vertices.push(-w+c,b,z,w-c,b,z,w,b+c,z,w,t-c,z,w-c,t,z,-w+c,t,z,-w,t-c,z,-w,b+c,z)
  }
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++){
    const a=i*8+j,b=i*8+(j+1)%8,c=(i+1)*8+(j+1)%8,d=(i+1)*8+j
    indices.push(a,b,c,a,c,d)
  }
  const end=(rings.length-1)*8
  for(let j=1;j<7;j++)indices.push(0,j+1,j,end,end+j,end+j+1)
  const indexed=new THREE.BufferGeometry();indexed.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));indexed.setIndex(indices)
  const geometry=indexed.toNonIndexed();indexed.dispose();geometry.computeVertexNormals();return geometry
}
