import * as THREE from 'three'

/** Static 128px sky reflection. Generated once, never recaptured during driving. */
export function outdoorReflections(renderer:THREE.WebGLRenderer,sky:THREE.Mesh){
  const scene=new THREE.Scene(),copy=sky.clone(),generator=new THREE.PMREMGenerator(renderer)
  copy.position.set(0,0,0);scene.add(copy)
  try{return generator.fromScene(scene,.07,.1,1000,{size:128})}finally{generator.dispose()}
}
export function contactShadow(){
  const size=64,pixels=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const radius=Math.hypot((x-size/2)/(size/2),(y-size/2)/(size/2)),i=(y*size+x)*4;pixels.set([12,17,20,Math.round(Math.max(0,1-radius)**1.4*210)],i)}
  const map=new THREE.DataTexture(pixels,size,size);map.needsUpdate=true;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearFilter
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false}))
  shadow.rotation.x=-Math.PI/2;shadow.renderOrder=1;return shadow
}
export const graphicsPreset=(quality:'low'|'medium'|'high'|'ultra')=>quality==='ultra'?{pixelRatio:2,shadows:true,shadowSize:3072,dense:true}:quality==='high'?{pixelRatio:1.5,shadows:true,shadowSize:2048,dense:true}:quality==='medium'?{pixelRatio:1.25,shadows:true,shadowSize:1024,dense:false}:{pixelRatio:1,shadows:false,shadowSize:512,dense:false}
