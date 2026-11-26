import * as THREE from 'three'
import {createHash} from 'node:crypto'
import {buildCar,disposeObject} from '../lib/rally/car-model'
import {VEHICLES} from '../lib/rally/vehicles'
const records=[]
for(const v of VEHICLES){
 const m=buildCar(v,'#d63d30')
 m.car.updateMatrixWorld(true)
 const rows:string[]=[];let meshes=0
 for(const root of [m.exterior,m.interior,...m.wheels])root.traverse(o=>{
  if(!(o instanceof THREE.Mesh))return
  const g=o.geometry,p=g.getAttribute('position');if(!p)return
  meshes++
  const n=g.index?g.index.count:p.count,point=new THREE.Vector3()
  const mat=o.material as THREE.MeshStandardMaterial
  const color=mat.color?.getHexString()??''
  for(let i=0;i<n;i+=3){
   const triangle=[]
   for(let j=0;j<3;j++){point.fromBufferAttribute(p,g.index?g.index.getX(i+j):i+j).applyMatrix4(o.matrixWorld);triangle.push(point.toArray().map(x=>x.toFixed(3)).join(','))}
   rows.push(color+':'+triangle.join(';'))
  }
 })
 records.push({id:v.id,meshes,triangles:rows.length,hash:createHash('sha256').update(rows.sort().join('|')).digest('hex')})
 disposeObject(m.car)
}
console.log(JSON.stringify(records))

