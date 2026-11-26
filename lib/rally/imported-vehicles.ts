import * as THREE from 'three'
import imported from './imported-vehicle-data.json'
import type {Vehicle} from './vehicles'
import type {Shell,BodyFamily} from './body-shells'
import {vehicleDimensions} from './vehicle-dimensions'

type Surface={material:string;color:string;positions:number[];normals:number[]}
type Asset={file:string;family:BodyFamily;parts:{name:string;wheel:boolean;surfaces:Surface[]}[]}
const assets=imported as unknown as Record<string,Asset>
const boxOf=(positions:number[],filter?:(x:number,y:number,z:number)=>boolean)=>{
 const b=new THREE.Box3(),p=new THREE.Vector3()
 for(let i=0;i<positions.length;i+=3){p.fromArray(positions,i);if(!filter||filter(p.x,p.y,p.z))b.expandByPoint(p)}
 return b
}
const smooth=(x:number)=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x)}

// Asset conversion is offline; fitting runs once at construction, never in the
// physics/render loop. Each car owns its geometries and materials for safe disposal.
export function buildImportedVehicle(v:Vehicle,exterior:THREE.Group,car:THREE.Group,paint:THREE.MeshStandardMaterial,brake:THREE.MeshStandardMaterial){
 const asset=assets[v.id];if(!asset)throw Error('Missing imported vehicle: '+v.id)
 const d=vehicleDimensions(v),wheelParts=asset.parts.filter(p=>p.wheel),bodyParts=asset.parts.filter(p=>!p.wheel)
 const wheelBounds=new THREE.Box3()
 for(const p of wheelParts)for(const s of p.surfaces)wheelBounds.union(boxOf(s.positions))
 const splitZ=(wheelBounds.min.z+wheelBounds.max.z)/2
 const sourceWheels=Array.from({length:4},()=>new THREE.Box3())
 const sourceIndex=(x:number,z:number)=>(x>0?0:2)+(z>splitZ?0:1) // source +Z forward, rotate 180° about Y
 for(const p of wheelParts)for(const s of p.surfaces)for(let i=0;i<s.positions.length;i+=3){
  const [x,y,z]=s.positions.slice(i,i+3);sourceWheels[sourceIndex(x,z)].expandByPoint(new THREE.Vector3(x,y,z))
 }
 const centers=sourceWheels.map(b=>b.getCenter(new THREE.Vector3()))
 if(sourceWheels.some(b=>b.isEmpty()))throw Error(v.id+' is missing a wheel attachment')
 const sourceRadius=sourceWheels.reduce((r,b)=>r+Math.max(b.max.y-b.min.y,b.max.z-b.min.z)/8,0)
 const frontZ=(centers[0].z+centers[2].z)/2,rearZ=(centers[1].z+centers[3].z)/2,midZ=(frontZ+rearZ)/2
 const sourceTrack=centers.reduce((n,c)=>n+Math.abs(c.x)/4,0)
 const sx=d.halfTrack/sourceTrack,sz=v.wheelbase/(frontZ-rearZ),sy=d.radiusWorld/sourceRadius
 const wheelY=centers.reduce((n,c)=>n+c.y/4,0)
 const rawBody=new THREE.Box3()
 for(const p of bodyParts)for(const s of p.surfaces)rawBody.union(boxOf(s.positions))
 // Keep circular arch envelopes at physical wheel size while fitting wheelbase.
 // Upper cabin proportions are independently fitted; low sports cars stay low.
 const belt=d.radiusWorld*2+.12,rawRoof=d.radiusWorld+(rawBody.max.y-wheelY)*sy
 const naturalRoof=(rawBody.max.y-wheelY)*(sx+sz)*.5+d.radiusWorld
 const roof=Math.max(belt+.32,Math.min(rawRoof,naturalRoof*1.06))
 const roofTaper: Partial<Record<string,number>> = {'spec-01':.065,'falcon-rs4':.035,'raven-911r':.11,'raptor-gt':.14,'atlas-x4':.018}
 const fit=(x:number,y:number,z:number)=>{
  let wz=-(z-midZ)*sz,wy=d.radiusWorld+(y-wheelY)*sy
  const axle=z>midZ?frontZ:rearZ,delta=z-axle,near=1-smooth((Math.abs(delta)/sourceRadius-1.25)/1.3)
  wz-=delta*(Math.max(sz,sy)-sz)*near*(1-smooth((wy-belt)/.35))
  if(wy>belt&&rawRoof>belt)wy=belt+(wy-belt)*(roof-belt)/(rawRoof-belt)
  const cabin = smooth((wy-belt)/Math.max(.25,roof-belt))
  return [-x*sx*(1-cabin*(roofTaper[v.id]??0)),wy-(v.rideHeight??0),wz]
 }
 const isGlass=(s:Surface)=>/glass|window/i.test(s.material)
 const isBrake=(s:Surface)=>/tail|rear light|brakelight/i.test(s.material)||(/light/i.test(s.material)&&new THREE.Color(s.color).r>.5&&new THREE.Color(s.color).g<.1)
 const isHead=(s:Surface)=>/headlight/i.test(s.material)||(/^light$/i.test(s.material)&&!isBrake(s))
 const materials=new Map<string,THREE.MeshStandardMaterial>(),glassBounds=new THREE.Box3(),bodyBounds=new THREE.Box3()
 const dominant=new Map<string,number>()
 for(const p of bodyParts)for(const s of p.surfaces){
  if(isGlass(s)||isHead(s)||isBrake(s))continue
  const c=new THREE.Color(s.color),chromatic=Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)>.015
  const candidate=/^body (?!black|white)|^(Blue|LightBlue|White|Orange)$/.test(s.material)||s.material==='metallic'&&(chromatic||v.id==='apex-04')||v.id==='ridgeback-x'&&s.color==='#4e8aac'
  if(!candidate)continue
  let area=0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c3=new THREE.Vector3()
  for(let i=0;i<s.positions.length;i+=9){a.fromArray(s.positions,i);b.fromArray(s.positions,i+3).sub(a);c3.fromArray(s.positions,i+6).sub(a);area+=b.cross(c3).length()}
  dominant.set(s.material+'|'+s.color,(dominant.get(s.material+'|'+s.color)??0)+area)
 }
 // This author's supercar uses a larger dark undertray than its painted skin.
 const primary=v.id==='apex-04'?'metallic|#585858':[...dominant.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]
 const getMaterial=(s:Surface,wheel=false)=>{
  const key=(wheel?'wheel:':'')+s.material+'|'+s.color
  if(!wheel&&isBrake(s))return brake
  if(!wheel&&(key===primary||s.material==='DarkOrange'))return paint
  if(!materials.has(key)){
   const glass=!wheel&&isGlass(s),head=!wheel&&isHead(s)
   const m=new THREE.MeshStandardMaterial({color:glass?'#56727d':head?'#f5ebd0':wheel&&/wheels|grey|metallic/i.test(s.material)?'#8d969a':s.color,roughness:glass?.19:wheel?.79:.55,metalness:glass?.12:/metallic|grey|wheel/i.test(s.material)?.25:0,transparent:glass,opacity:glass?.28:1,depthWrite:!glass,side:THREE.DoubleSide,envMapIntensity:.4})
   if(glass)m.forceSinglePass=true
   if(head){m.emissive.set('#eadbb9');m.emissiveIntensity=.25}
   materials.set(key,m)
  }
  return materials.get(key)!
 }
 for(const part of bodyParts)for(const s of part.surfaces){
  const positions=s.positions.slice()
  for(let i=0;i<positions.length;i+=3){const xyz=fit(positions[i],positions[i+1],positions[i+2]);positions.splice(i,3,...xyz);const p=new THREE.Vector3(...xyz as [number,number,number]);bodyBounds.expandByPoint(p);if(isGlass(s)&&Math.abs(p.x)<d.halfTrack*.93)glassBounds.expandByPoint(p)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));const normals=s.normals.slice();for(let i=0;i<normals.length;i+=3){const n=new THREE.Vector3(-normals[i]/sx,normals[i+1]/sy,-normals[i+2]/sz).normalize();normals[i]=n.x;normals[i+1]=n.y;normals[i+2]=n.z}if(normals.length)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));else g.computeVertexNormals()
  const mesh=new THREE.Mesh(g,getMaterial(s));mesh.name='imported:'+part.name;mesh.castShadow=!isGlass(s);mesh.receiveShadow=true;exterior.add(mesh)
 }
 const wheels:THREE.Group[]=[],spinners:THREE.Group[]=[]
 for(let index=0;index<4;index++){
  const side=index<2?-1:1,front=index%2===0,center=centers[index],wheel=new THREE.Group(),spinner=new THREE.Group()
  wheel.position.set(side*d.halfTrack,d.radiusWorld,front?-d.halfWheelbase:d.halfWheelbase);wheel.add(spinner);car.add(wheel);wheels.push(wheel);spinners.push(spinner)
  let radius=0,lowY=Infinity,lowZ=0
  for(const part of wheelParts)for(const s of part.surfaces)for(let j=0;j<s.positions.length;j+=3){if(sourceIndex(s.positions[j],s.positions[j+2])!==index)continue
   const y=s.positions[j+1]-center.y,z=-(s.positions[j+2]-center.z);radius=Math.max(radius,Math.hypot(y,z));if(y<lowY){lowY=y;lowZ=z}
  }
  const scale=d.radiusWorld/radius,restAngle=Math.PI-Math.atan2(lowZ,lowY),cs=Math.cos(restAngle),sn=Math.sin(restAngle)
  const half=(sourceWheels[index].max.x-sourceWheels[index].min.x)*scale/2
  spinner.userData={wheelSide:side,rimRadius:d.radiusWorld*.62,wheelHalf:half+.005}
  for(const part of wheelParts)for(const s of part.surfaces){const pos:number[]=[],norm:number[]=[]
   for(let j=0;j<s.positions.length;j+=9){let x=0,z=0;for(let k=0;k<9;k+=3){x+=s.positions[j+k];z+=s.positions[j+k+2]}
    if(sourceIndex(x/3,z/3)!==index)continue
    for(let k=0;k<9;k+=3){const y=(s.positions[j+k+1]-center.y)*scale,z=-(s.positions[j+k+2]-center.z)*scale;pos.push(-(s.positions[j+k]-center.x)*scale,y*cs-z*sn,y*sn+z*cs);if(s.normals.length){const ny=s.normals[j+k+1],nz=-s.normals[j+k+2];norm.push(-s.normals[j+k],ny*cs-nz*sn,ny*sn+nz*cs)}}
   }
   if(!pos.length)continue
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(norm.length)g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));else g.computeVertexNormals()
   const mesh=new THREE.Mesh(g,getMaterial(s,true));mesh.name='imported-wheel:'+part.name;mesh.castShadow=true;mesh.receiveShadow=true;spinner.add(mesh)
  }
 }
 if(glassBounds.isEmpty())throw Error(v.id+' is missing cabin glass')
 const b=bodyBounds,w=glassBounds
 const shell:Shell={family:asset.family,nose:b.min.z,tail:b.max.z,side:d.halfTrack,roof:roof,roofWidth:Math.min(d.halfTrack*.83,(w.max.x-w.min.x)*.5),belt:w.min.y,noseWidth:d.halfTrack*.9,tailWidth:d.halfTrack*.9,noseHeight:Math.min(belt,w.min.y-.05),tailHeight:Math.min(belt,w.min.y),glassFront:w.min.z,glassRear:w.max.z,roofFront:w.min.z+(w.max.z-w.min.z)*.24,roofRear:w.max.z-(w.max.z-w.min.z)*.15,wing:0}
 exterior.userData.importedAsset=asset.file;exterior.userData.vehicleId=v.id
 return {shell,wheels,spinners,glassBounds:w,bodyBounds:b}
}
