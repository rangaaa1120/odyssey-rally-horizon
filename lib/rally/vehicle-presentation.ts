import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// One small static reflection map per renderer, not a live reflection camera.
export function studioReflections(renderer:THREE.WebGLRenderer){
  const room=new RoomEnvironment(),generator=new THREE.PMREMGenerator(renderer)
  try{return generator.fromScene(room,.025,.1,100,{size:128})}
  finally{room.dispose();generator.dispose()}
}

export function vehicleBounds(model:{car:THREE.Group;exterior:THREE.Group;wheels:THREE.Group[]}){
  model.car.updateMatrixWorld(true)
  // The hidden cockpit/driver rig must not change exterior showroom framing.
  const bounds=new THREE.Box3().setFromObject(model.exterior)
  const tireBounds=new THREE.Box3()
  for(const wheel of model.wheels)tireBounds.expandByObject(wheel)
  bounds.union(tireBounds)
  // The display surface belongs at the tire contact patch, not at the lowest
  // body accessory (which can move with suspension/ride-height customization).
  return {center:bounds.getCenter(new THREE.Vector3()),size:bounds.getSize(new THREE.Vector3()),floor:tireBounds.min.y}
}

// Fits the complete body at every orbit angle, including long raid trucks.
// Only called after a model or viewport change; no scene traversal per frame.
export function presentationDistance(size:THREE.Vector3,aspect:number,fov:number,elevation=.26){
  const tangent=Math.tan(THREE.MathUtils.degToRad(fov)*.5),horizontal=tangent*Math.max(.2,aspect)
  const radius=Math.hypot(size.x,size.z)*.5,height=size.y*.5,sin=Math.sin(elevation),cos=Math.cos(elevation)
  const wide=radius*Math.sqrt(1/(horizontal*horizontal)+cos*cos)+height*sin
  const tall=(height*cos+radius*sin)/tangent+radius*cos+height*sin
  return Math.max(wide,tall)*1.1
}
