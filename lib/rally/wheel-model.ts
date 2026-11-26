import * as THREE from 'three'
import { batchRigidMeshes } from './mesh-batch'
import type { Appearance } from './vehicle-options'

// Revolve an authored cross-section around the existing X axle. Unlike a capped
// cylinder this leaves a real opening for the rim, spokes and brake hardware.
function axleProfile(profile:readonly (readonly [number,number])[],segments=32){
  const vertices:number[]=[],indices:number[]=[]
  for(let i=0;i<=segments;i++){
    const angle=i/segments*Math.PI*2
    for(const [x,r] of profile)vertices.push(x,Math.cos(angle)*r,Math.sin(angle)*r)
  }
  const n=profile.length
  for(let i=0;i<segments;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n,c=(i+1)*n+(j+1)%n,d=(i+1)*n+j
    indices.push(a,c,b,a,d,c)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals()
  return geometry
}

function add(group:THREE.Group,geometry:THREE.BufferGeometry,material:THREE.MeshStandardMaterial,name=''){
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh
}

export const stockWheelSpokes:Record<string,number>={'spec-01':5,'swift-02':6,'rover-03':6,'apex-04':8,'falcon-rs4':5,'vortex-xr':10,'strada-hf':8,'auron-qr':6,'raven-911r':5,'kairo-gt':8,'titan-grx':10,'raptor-gt':6,'atlas-x4':6,'terra-4x':8,'ridgeback-x':6,'overland-80':8}
export function buildWheelHardware(wheel:THREE.Group,spinner:THREE.Group,side:number,radius:number,material:(color:string)=>THREE.MeshStandardMaterial,sport=false,classic=false){
  const offroad=radius>.46,half=offroad?.145:.125,rim=radius*(offroad?.60:sport?.70:classic?.63:.67)
  wheel.userData.rimRadius=rim;spinner.userData.rimRadius=rim;spinner.userData.wheelSide=side;spinner.userData.wheelHalf=half
  const rubber=material('#171b1d');rubber.roughness=.97
  add(spinner,axleProfile([[-half*.84,rim],[-half,rim+.035],[-half,radius*.84],[-half*.73,radius-.006],[half*.73,radius-.006],[half,radius*.84],[half,rim+.035],[half*.84,rim]]),rubber,'rally-tire')
  for(const end of [-1,1]){
    const rib=add(spinner,axleProfile([[-.003,radius*.79],[-.003,radius*.805],[.003,radius*.805],[.003,radius*.79]],32),rubber,'sidewall-rib');rib.position.x=end*half
  }
  // A single mesh of shallow chevrons: readable tread without hundreds of cubes
  // or another alpha texture. The physical radius is deliberately unchanged.
  const vertices:number[]=[],indices:number[]=[],blocks=offroad?22:28
  for(let i=0;i<blocks;i++)for(const sign of [-1,1]){
    const a=i/blocks*Math.PI*2,offset=vertices.length/3
    for(const [x,angle] of [[sign*.008,a-.025],[sign*half*.7,a+.035],[sign*half*.7,a+.095],[sign*.008,a+.035]])vertices.push(x,Math.cos(angle)*radius,Math.sin(angle)*radius)
    if(sign>0)indices.push(offset,offset+2,offset+1,offset,offset+3,offset+2)
    else indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  const tread=new THREE.BufferGeometry();tread.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));tread.setIndex(indices);tread.computeVertexNormals()
  const treadRubber=material('#24292a');treadRubber.roughness=1
  add(spinner,tread,treadRubber,'tire-tread')
  const steel=material('#8a9294');steel.roughness=.56;steel.metalness=.8
  const disc=add(wheel,axleProfile([[-.009,.065],[-.009,rim*.81],[.009,rim*.81],[.009,.065]],20),steel,'brake-disc');disc.position.x=side*(half-.06)
  const caliper=add(wheel,new THREE.BoxGeometry(.072,rim*.57,.095),material('#a6452b'),'brake-caliper');caliper.position.set(side*(half-.025),rim*.47,-rim*.44);caliper.rotation.x=-.68
  batchRigidMeshes(wheel,new Set([spinner]))
}

export function buildWheelFace(group:THREE.Group,style:Appearance['wheelStyle'],paint:THREE.MeshStandardMaterial,side:number,rim:number,half:number,stockSpokes=5){
  const dark=new THREE.MeshStandardMaterial({color:'#363e42',roughness:.52,metalness:.7})
  const barrel=add(group,axleProfile([[-half*.84,rim-.018],[-half*.84,rim],[half*.84,rim],[half*.84,rim-.018]],24),paint);barrel.name='alloy-barrel'
  const face=side*(half*.88)
  // Deep-dish bevel on each lip. Front spokes are truly open, so brake hardware
  // stays visible, including when the existing customization changes rim style.
  for(const end of [-1,1]){
    const lip=add(group,axleProfile([[-.014,rim-.02],[0,rim+.006],[.014,rim-.012],[.007,rim-.035]],24),paint);lip.position.x=end*half*.85
  }
  const count=style==='multi'?10:stockSpokes
  if(style==='disc'){
    const disc=add(group,axleProfile([[-.006,.072],[-.006,rim*.85],[.006,rim*.88],[.006,.072]],24),paint);disc.position.x=face-side*.008
    // Vent indents distinguish the gravel aero cover from an empty flat cylinder.
    for(let i=0;i<8;i++){
      const vent=add(group,new THREE.BoxGeometry(.006,.019,.068),dark),angle=i*Math.PI/4
      vent.position.set(face+side*.008,Math.cos(angle)*rim*.69,Math.sin(angle)*rim*.69);vent.rotation.x=angle
    }
  }else for(let i=0;i<count;i++){
    const angle=i/count*Math.PI*2,inner=.065,outer=rim-.034,width=style==='multi'?.021:.038
    const positions:number[]=[],indices:number[]=[]
    for(const depth of [-.009,.009])for(const [r,w] of [[inner,-width*.62],[outer,-width],[outer,width],[inner,width*.62]]){
      positions.push(face+depth-side*(r/outer)*.015,Math.cos(angle)*r-Math.sin(angle)*w,Math.sin(angle)*r+Math.cos(angle)*w)
    }
    indices.push(0,2,1,0,3,2,4,5,6,4,6,7)
    for(let j=0;j<4;j++)indices.push(j,(j+1)%4,(j+1)%4+4,j,(j+1)%4+4,j+4)
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();add(group,g,paint)
  }
  const hub=add(group,new THREE.CylinderGeometry(.065,.07,.042,12),paint);hub.rotation.z=Math.PI/2;hub.position.x=face
  for(let i=0;i<5;i++){
    const bolt=add(group,new THREE.CylinderGeometry(.011,.011,.013,5),dark);bolt.rotation.z=Math.PI/2;bolt.position.set(face+side*.026,Math.cos(i*Math.PI*2/5)*.044,Math.sin(i*Math.PI*2/5)*.044)
  }
  batchRigidMeshes(group)
}
