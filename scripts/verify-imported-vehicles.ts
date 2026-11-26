import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import * as THREE from 'three'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {VEHICLES} from '../lib/rally/vehicles'
import {defaultAppearance} from '../lib/rally/vehicle-options'
import {vehicleDimensions} from '../lib/rally/vehicle-dimensions'
import {vehicleBounds} from '../lib/rally/vehicle-presentation'

const results=[],sources=new Set<string>(),signatures=new Set<string>()
for(const v of VEHICLES){
 const m=buildCar(v,'#cd4533',false,defaultAppearance()),d=vehicleDimensions(v),hash=createHash('sha256')
 assert(fs.existsSync(m.exterior.userData.importedAsset),v.id+' original licensed asset archived')
 sources.add(m.exterior.userData.importedAsset)
 let triangles=0,meshes=0,glass=0,paint=0
 m.car.traverse(o=>{if(!(o instanceof THREE.Mesh))return
  const p=o.geometry.getAttribute('position');if(!p)return
  for(const value of p.array)assert(Number.isFinite(value),v.id+' finite vertices')
  triangles+=(o.geometry.index?.count??p.count)/3;meshes++
  if(o.parent===m.exterior){hash.update(Buffer.from(p.array.buffer,p.array.byteOffset,p.array.byteLength))
   for(const mat of [].concat(o.material as any) as THREE.MeshStandardMaterial[]){if(mat.transparent){glass++;assert(mat.opacity<=.5)}if(mat.userData.paintRole){paint++;assert(!mat.transparent)}}
  }
 })
 assert(glass>0&&paint>0,v.id+' transparent glass and opaque customizable paint')
 signatures.add(hash.digest('hex'))
 m.car.updateMatrixWorld(true)
 assert(Math.abs(vehicleBounds(m).floor)<.003,v.id+' wheel contact '+vehicleBounds(m).floor)
 for(let i=0;i<4;i++){
  assert.deepEqual(m.wheels[i].position.toArray(),[i<2?-d.halfTrack:d.halfTrack,d.radiusWorld,i%2?d.halfWheelbase:-d.halfWheelbase])
  assert.equal(m.spinners[i].parent,m.wheels[i])
  const box=new THREE.Box3().setFromObject(m.spinners[i]);assert(box.max.x-box.min.x>.1)
  const side=i<2?-1:1,ray=new THREE.Raycaster(new THREE.Vector3(side*5,d.radiusWorld,m.wheels[i].position.z),new THREE.Vector3(-side,0,0))
  const hit=ray.intersectObject(m.exterior,true).find(h=>Math.abs(h.point.x)>d.halfTrack)
  assert(!hit,v.id+' outer imported body leaves wheel hub opening '+JSON.stringify(hit&&{point:hit.point.toArray(),name:hit.object.name,track:d.halfTrack,index:i}))
  for(const steer of [-.42,.42]){m.wheels[i].rotation.y=steer;m.car.updateMatrixWorld(true);const scale=m.spinners[i].getWorldScale(new THREE.Vector3());assert(Math.abs(scale.x-scale.y)<1e-8&&Math.abs(scale.y-scale.z)<1e-8)}
  m.wheels[i].rotation.y=0
 }
 const eye=m.driverSeat.getWorldPosition(new THREE.Vector3()),ray=new THREE.Raycaster(eye,new THREE.Vector3(0,0,-1)),hits=ray.intersectObject(m.exterior,true)
 const opaque=hits.filter(h=>!((h.object as THREE.Mesh).material as THREE.Material).transparent)
 assert(!opaque.some(h=>h.distance<2),v.id+' driver eye has unobstructed windshield '+JSON.stringify(opaque.map(h=>({d:h.distance,name:h.object.name}))))
 const paintMaterials:THREE.MeshStandardMaterial[]=[];m.exterior.traverse(o=>{if(o instanceof THREE.Mesh)for(const mat of [].concat(o.material as any) as THREE.MeshStandardMaterial[])if(mat.userData.paintRole)paintMaterials.push(mat)})
 m.setAppearance({...defaultAppearance('#25aaba'),livery:'side',wheelStyle:'disc',number:42})
 assert(paintMaterials.every(p=>p.color.getHexString()==='25aaba'),v.id+' paint customization')
 assert(triangles<35000&&meshes<160,v.id+' rendering budget '+triangles+'/'+meshes)
 results.push({id:v.id,source:m.exterior.userData.importedAsset,triangles,meshes,glass,paint,eye:eye.toArray(),status:'PASS'})
 disposeObject(m.car)
}
assert.equal(sources.size,VEHICLES.length);assert.equal(signatures.size,VEHICLES.length)
fs.writeFileSync('asset-sources/vehicles/model-verification.json',JSON.stringify(results,null,2))
console.log('PASS: all 16 licensed source models, unique geometry, fitted camera, four physical wheel pivots, open arches, ground contact, paint and rendering budgets.')


