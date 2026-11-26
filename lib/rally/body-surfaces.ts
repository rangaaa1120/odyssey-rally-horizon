import * as THREE from 'three'

export type Vertex=readonly [number,number,number]

// Authored surface tools: panels are meshes, not scaled boxes. Construction only.
export function panel(parent:THREE.Object3D,points:readonly Vertex[],material:THREE.Material,reverse=false){
  const geometry=new THREE.BufferGeometry(),indices:number[]=[]
  if(points.length>4){
    // End caps and pickup-bed outlines can be concave. A triangle fan fills
    // across their recesses, producing diagonal panels through open sections.
    const normal=new THREE.Vector3()
    for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];normal.x+=(a[1]-b[1])*(a[2]+b[2]);normal.y+=(a[2]-b[2])*(a[0]+b[0]);normal.z+=(a[0]-b[0])*(a[1]+b[1])}
    const axis=Math.abs(normal.x)>Math.abs(normal.y)?Math.abs(normal.x)>Math.abs(normal.z)?0:2:Math.abs(normal.y)>Math.abs(normal.z)?1:2
    const contour=points.map(p=>new THREE.Vector2(p[(axis+1)%3],p[(axis+2)%3]))
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(contour,[])){
      const ab=new THREE.Vector3(...points[b]).sub(new THREE.Vector3(...points[a])),ac=new THREE.Vector3(...points[c]).sub(new THREE.Vector3(...points[a]))
      const flip=(ab.cross(ac).dot(normal)<0)!==reverse
      indices.push(a,flip?c:b,flip?b:c)
    }
  }else for(let i=1;i<points.length-1;i++)indices.push(0,reverse?i+1:i,reverse?i:i+1)
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!material.transparent;mesh.receiveShadow=true;parent.add(mesh);return mesh
}

export function shellStrip(parent:THREE.Object3D,rings:readonly (readonly Vertex[])[],material:THREE.Material,closed=true){
  const vertices=rings.flat().flat(),indices:number[]=[],n=rings[0].length
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<(closed?n:n-1);j++){
    const a=i*n+j,b=i*n+(j+1)%n,c=(i+1)*n+(j+1)%n,d=(i+1)*n+j
    indices.push(a,b,d,b,c,d)
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!material.transparent;mesh.receiveShadow=true;parent.add(mesh);return mesh
}

export function seam(parent:THREE.Object3D,points:readonly Vertex[],material:THREE.Material,radius=.006){
  // CurvePath samples by total arc length: a short segment count skips corners
  // and cuts diagonally across windows/doors. Build each actual straight edge.
  const group=new THREE.Group();parent.add(group)
  for(let i=1;i<points.length;i++){
    const a=new THREE.Vector3(...points[i-1]),b=new THREE.Vector3(...points[i])
    if(a.distanceToSquared(b)<1e-12)continue
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,a.distanceTo(b),4),material)
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.sub(a).normalize());group.add(mesh)
  }
  // Keep rigid batching at the caller's level instead of adding nested draw calls.
  for(const child of [...group.children])parent.add(child)
  parent.remove(group);return group
}

// Closed bevelled extrusion for manufactured trim/lamp housings and aero sections.
export function insetExtrusion(parent:THREE.Object3D,outline:readonly (readonly [number,number])[],depth:number,material:THREE.Material,bevel=.02){
  const shape=new THREE.Shape();outline.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath()
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:bevel>0,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:4})
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!material.transparent;mesh.receiveShadow=true;parent.add(mesh);return mesh
}
