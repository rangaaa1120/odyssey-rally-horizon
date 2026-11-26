'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RallyWorld } from '@/lib/rally/world'
import { buildCar, disposeObject } from '@/lib/rally/car-model'
import { createAtmosphere } from '@/lib/rally/atmosphere'
import { STAGES, route, terrainHeight, withEnvironment } from '@/lib/rally/stages'
import type { Vehicle } from '@/lib/rally/vehicles'
import { presentationDistance, studioReflections, vehicleBounds } from '@/lib/rally/vehicle-presentation'

export function MenuScene({vehicle,appearance,color,high,reducedMotion,paused}:{vehicle:Vehicle;appearance:import('@/lib/rally/vehicle-options').Appearance;color:string;high:boolean;reducedMotion:boolean;paused:boolean}){
  const mount=useRef<HTMLDivElement>(null),flags=useRef({paused,reducedMotion}),selection=useRef({vehicle,color,appearance})
  const replace=useRef<((v:Vehicle,c:string,a:import('@/lib/rally/vehicle-options').Appearance)=>void)|null>(null),[failed,setFailed]=useState(false)
  flags.current={paused,reducedMotion};selection.current={vehicle,color,appearance}
  useEffect(()=>{
    const host=mount.current;if(!host)return
    let renderer:THREE.WebGLRenderer
    try{renderer=new THREE.WebGLRenderer({antialias:high,powerPreference:'low-power'})}catch{setFailed(true);return}
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,1,.1,650)
    const stage=withEnvironment(STAGES[0],{weather:'clear',timeOfDay:'sunset'}),world=new RallyWorld(stage,false),atmosphere=createAtmosphere(stage),park=route(stage,135)
    const position=new THREE.Vector3(park.x,terrainHeight(stage,park.x,park.z),park.z)
    renderer.setPixelRatio(Math.min(devicePixelRatio,high?1.35:1));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15
    renderer.shadowMap.enabled=high;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false
    const reflection=studioReflections(renderer);scene.environment=reflection.texture;scene.environmentIntensity=.28
    renderer.domElement.setAttribute('aria-label',`${vehicle.name} in a live mountain rally scene`);host.appendChild(renderer.domElement)
    scene.fog=new THREE.Fog(stage.sky,100,380);scene.add(world.group,atmosphere.sky,new THREE.HemisphereLight('#efe5dd',stage.ground,1.45))
    atmosphere.sky.position.copy(position)
    const sun=new THREE.DirectionalLight(atmosphere.sunColor,2.5);sun.position.copy(position).add(new THREE.Vector3(-30,40,-35));sun.target.position.copy(position);sun.castShadow=high;sun.shadow.mapSize.set(512,512);sun.shadow.camera.left=-8;sun.shadow.camera.right=8;sun.shadow.camera.top=8;sun.shadow.camera.bottom=-8;sun.shadow.normalBias=.025;scene.add(sun,sun.target)
    const fill=new THREE.DirectionalLight('#b8cedd',1.1);fill.position.copy(position).add(new THREE.Vector3(10,8,4));fill.target.position.copy(position);scene.add(fill,fill.target)
    let frame=0,last=0,time=0,drawn=false,distance=10,heroScale=1
    const center=position.clone(),size=new THREE.Vector3(2,2,4.5)
    const frameVehicle=()=>{distance=presentationDistance(size,camera.aspect,camera.fov,.19);heroScale=Math.max(.85,size.z/4.5)}
    let imported:THREE.Object3D|undefined,lastVisible=false
    let model:ReturnType<typeof buildCar>|undefined
    replace.current=(v,c,a)=>{drawn=false;if(model){model.car.removeFromParent();disposeObject(model.car)}model=buildCar(v,c,false,a);imported=model.car.getObjectByName(`active-polyfork-visual:${v.id}`);lastVisible=false;model.car.position.copy(position);scene.add(model.car);const bounds=vehicleBounds(model);center.copy(bounds.center);size.copy(bounds.size);frameVehicle();renderer.shadowMap.needsUpdate=true;renderer.domElement.setAttribute('aria-label',`${v.name} in a live mountain rally scene`)}
    replace.current(selection.current.vehicle,selection.current.color,selection.current.appearance)
    const resize=()=>{drawn=false;const w=host.clientWidth,h=host.clientHeight;renderer.setSize(Math.max(1,w),Math.max(1,h));camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();frameVehicle()}
    const observer=new ResizeObserver(resize);observer.observe(host);resize()
    const draw=(now:number)=>{
      frame=requestAnimationFrame(draw)
      if(document.hidden||flags.current.paused){last=now;return}
      if(now-last<1000/30)return
      const dt=Math.min(.05,(now-(last||now))/1000);last=now
      if(imported&&imported.visible!==lastVisible){drawn=false;lastVisible=imported.visible;renderer.shadowMap.needsUpdate=true}
      if(!flags.current.reducedMotion)time+=dt
      const drift=flags.current.reducedMotion?0:Math.sin(time*.14)*.035,angle=.83+drift
      camera.position.set(center.x+Math.sin(angle)*distance,center.y+Math.sin(.19)*distance,center.z-Math.cos(angle)*distance)
      camera.lookAt(center.x,center.y+.12*heroScale,center.z)
      world.update(position.x,position.y,position.z,flags.current.reducedMotion?0:dt,0)
      if(!flags.current.reducedMotion||!drawn){renderer.render(scene,camera);drawn=true}
    }
    const lost=(e:Event)=>{e.preventDefault();setFailed(true);cancelAnimationFrame(frame)}
    renderer.domElement.addEventListener('webglcontextlost',lost);frame=requestAnimationFrame(draw)
    return()=>{replace.current=null;cancelAnimationFrame(frame);observer.disconnect();renderer.domElement.removeEventListener('webglcontextlost',lost);scene.environment=null;reflection.dispose();disposeObject(scene);sun.shadow.dispose();renderer.dispose();renderer.domElement.remove()}
  },[high])
  useEffect(()=>{replace.current?.(vehicle,color,appearance)},[vehicle.id,color,JSON.stringify(appearance),vehicle.rideHeight])
  return <div className="menu-scene" ref={mount} aria-hidden="true">{failed&&<img src="/images/rally-horizon.png" alt=""/>}</div>
}
