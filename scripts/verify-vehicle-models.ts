import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as THREE from 'three'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {VEHICLES} from '../lib/rally/vehicles'
import {BODY_SHELLS,buildShell} from '../lib/rally/body-shells'
import {defaultAppearance} from '../lib/rally/vehicle-options'
import {vehicleDimensions} from '../lib/rally/vehicle-dimensions'
import {vehicleBounds} from '../lib/rally/vehicle-presentation'

const silhouettes=new Set<string>()
for(const v of VEHICLES){
  const model=buildCar(v,'#d63d30',false,defaultAppearance()),signature=createHash('sha256')
  let triangles=0,draws=0
  for(const group of [model.exterior,...model.wheels])group.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||!o.visible)return
    const position=o.geometry.getAttribute('position');if(!position)return
    for(const value of position.array)assert(Number.isFinite(value),v.id+' finite model vertices')
    triangles+=(o.geometry.index?.count??position.count)/3;draws++
    if(group===model.exterior)signature.update(Buffer.from(position.array.buffer,position.array.byteOffset,position.array.byteLength))
  })
  silhouettes.add(signature.digest('hex'))
  assert(triangles<22000,v.id+' bounded exterior triangle count: '+triangles)
  assert(draws<110,v.id+' batched exterior draw count: '+draws)
  model.car.updateMatrixWorld(true)
  const d=vehicleDimensions(v)
  assert.deepEqual(model.car.scale.toArray(),[1,1,1],'Rigid metre-space root')
  assert(Math.abs(vehicleBounds(model).floor)<.001,v.id+' tires contact ground')
  for(let i=0;i<4;i++){
    const wheel=model.wheels[i]
    assert.deepEqual(wheel.position.toArray(),[i<2?-d.halfTrack:d.halfTrack,d.radiusWorld,i%2?d.halfWheelbase:-d.halfWheelbase])
    assert.equal(model.spinners[i].parent,wheel,'Spinning rim/tire stays under its steering pivot')
    for(const steer of [-.42,0,.42]){
      wheel.rotation.y=steer;model.car.updateMatrixWorld(true)
      const scale=model.spinners[i].getWorldScale(new THREE.Vector3())
      assert(Math.abs(scale.x-scale.y)<1e-8&&Math.abs(scale.y-scale.z)<1e-8,v.id+' round tires while steering')
    }
    wheel.rotation.y=0
  }
  // Ray-test the actual shell independently of tires: no body slab through wheel hubs.
  const shell=new THREE.Group(),mat=new THREE.MeshStandardMaterial(),cache=new Map<string,THREE.MeshStandardMaterial>()
  buildShell(v.id,shell,'#d63d30',c=>{if(!cache.has(c))cache.set(c,new THREE.MeshStandardMaterial({color:c}));return cache.get(c)!},mat,v.body==='utility')
  shell.updateMatrixWorld(true)
  for(const z of [-1.25,1.25]){
    const radius=v.body==='utility'?.49:.43,ray=new THREE.Raycaster(new THREE.Vector3(2,radius,z),new THREE.Vector3(-1,0,0))
    assert(!ray.intersectObject(shell,true).some(hit=>hit.point.x>.84),'Wheel opening must not contain solid body: '+v.id)
  }
  assert(BODY_SHELLS[v.id].roof>BODY_SHELLS[v.id].belt,'Roof above beltline')
  console.log(v.id,Math.round(triangles)+' exterior triangles',draws+' meshes')
  disposeObject(shell);disposeObject(model.car)
}
assert.equal(silhouettes.size,VEHICLES.length,'Every existing vehicle has distinct body geometry')
console.log('PASS: 16 unique finite models, open wheel arches, physics-aligned wheel pivots, round steered tires, ground contact and bounded render cost.')
