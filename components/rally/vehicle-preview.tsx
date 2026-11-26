'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { buildCar, disposeObject } from '@/lib/rally/car-model'
import type {Appearance} from '@/lib/rally/vehicle-options'
import type {Vehicle} from '@/lib/rally/vehicles'
import { getVehicle } from '@/lib/rally/vehicles'
import { RallyAudio } from '@/lib/rally/audio'
import { launchRPM, launchPhase } from '@/lib/rally/startup'
import { garageScene } from '@/lib/rally/garage-scene'
import { presentationDistance, studioReflections, vehicleBounds } from '@/lib/rally/vehicle-presentation'

export function VehiclePreview({ id, color, appearance, vehicle, reducedMotion, heritage=false, showroom=false, volume=35 }: { id:string; color:string; appearance?:Appearance;vehicle?:Vehicle; reducedMotion?:boolean; heritage?:boolean; showroom?:boolean; volume?:number }) {
  const mount=useRef<HTMLDivElement>(null)
  const previewModel=useRef<ReturnType<typeof buildCar>|null>(null)
  const currentVehicle=useRef(vehicle);currentVehicle.current=vehicle
  const drag=useRef({active:false,x:0,angle:0})
  const toggleEngine=useRef<()=>void>(()=>{})
  const refreshPresentation=useRef<()=>void>(()=>{})
  const [engine,setEngine]=useState({phase:'ENGINE OFF',rpm:0})
  const [unavailable,setUnavailable]=useState(false)
  useEffect(()=>{
    const host=mount.current;if(!host)return
    let renderer:THREE.WebGLRenderer
    try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})}catch{setUnavailable(true);return}
    setUnavailable(false)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.3));renderer.toneMapping=THREE.ACESFilmicToneMapping
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
    host.appendChild(renderer.domElement)
    let startTime=-1,elapsed=0,lastTelemetry=0
    const audio=new RallyAudio(100,'first-light',id)
    toggleEngine.current=()=>{if(startTime>=0){startTime=-1;audio.update(0,0,0,0,true);setEngine({phase:'ENGINE OFF',rpm:0})}else{audio.unlock();audio.resetStartup();startTime=performance.now();setEngine({phase:'IGNITION',rpm:0})}}
    setEngine({phase:'ENGINE OFF',rpm:0})
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,.1,75),reflection=studioReflections(renderer)
    scene.environment=reflection.texture;scene.environmentIntensity=.52
    scene.add(new THREE.HemisphereLight('#eaeff1','#514637',1.19))
    const key=new THREE.DirectionalLight('#ffe6cd',2.7);key.position.set(-3,6,-4);key.castShadow=true
    key.shadow.mapSize.set(512,512);key.shadow.camera.left=-4.5;key.shadow.camera.right=4.5;key.shadow.camera.top=4.5;key.shadow.camera.bottom=-4.5
    key.shadow.camera.near=.5;key.shadow.camera.far=20;key.shadow.normalBias=.015;key.shadow.bias=-.00015;scene.add(key,key.target)
    const rim=new THREE.DirectionalLight('#b2d5ef',1.8);rim.position.set(4,3,4);scene.add(rim)
    const model=buildCar(vehicle??getVehicle(id),color,heritage,appearance);previewModel.current=model;scene.add(model.car)
    const workshop=showroom?garageScene(scene):null
    const framing=vehicleBounds(model),floorRadius=Math.max(3.2,Math.hypot(framing.size.x,framing.size.z)*.5+.35)
    const floor=new THREE.Mesh(new THREE.CylinderGeometry(floorRadius,floorRadius+.12,.08,48),new THREE.MeshStandardMaterial({color:'#293431',roughness:.72,metalness:.1}));floor.position.set(framing.center.x,framing.floor-.04,framing.center.z);floor.receiveShadow=true;scene.add(floor)
    const imported=model.car.getObjectByName(`active-polyfork-visual:${id}`)
    let distance=10,dirty=true,lastOrbit=Infinity,lastVisible=false
    const heritageBackdrop=new THREE.Group();scene.add(heritageBackdrop)
    if(heritage){
      const wallMat=new THREE.MeshStandardMaterial({color:'#776c57',roughness:1}),woodMat=new THREE.MeshStandardMaterial({color:'#4d5146',roughness:1})
      const wall=new THREE.Mesh(new THREE.BoxGeometry(8,4,.2),wallMat);wall.position.set(0,1.7,3);heritageBackdrop.add(wall)
      for(const x of [-3.6,3.6]){const beam=new THREE.Mesh(new THREE.BoxGeometry(.18,4,.18),woodMat);beam.position.set(x,1.7,2.7);heritageBackdrop.add(beam)}
      const bench=new THREE.Mesh(new THREE.BoxGeometry(2,.15,.7),woodMat);bench.position.set(-2.5,1,2.4);heritageBackdrop.add(bench)
      const crate=new THREE.Mesh(new THREE.BoxGeometry(.6,.5,.5),wallMat);crate.position.set(-2.5,1.3,2.3);heritageBackdrop.add(crate)
    }
    refreshPresentation.current=()=>{
      model.body.position.y=currentVehicle.current?.rideHeight??0
      const next=vehicleBounds(model);framing.center.copy(next.center);framing.size.copy(next.size)
      floor.position.set(next.center.x,next.floor-.04,next.center.z)
      distance=presentationDistance(framing.size,camera.aspect,camera.fov)
      renderer.shadowMap.needsUpdate=true;dirty=true
    }
    const resize=()=>{renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight));camera.aspect=host.clientWidth/Math.max(1,host.clientHeight);camera.updateProjectionMatrix();refreshPresentation.current()}
    const observer=new ResizeObserver(resize);observer.observe(host);resize()
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    let frame=0,last=0
    const visibility=()=>{if(document.hidden)audio.update(0,0,0,0,true)}
    document.addEventListener('visibilitychange',visibility)
    const loop=(now:number)=>{
      frame=requestAnimationFrame(loop);if(now-last<33||document.hidden)return
      const dt=Math.min(.05,(now-last)/1000);last=now;elapsed+=dt
      const motion=!reducedMotion&&!media.matches
      if(showroom){
        const t=startTime<0?0:Math.min(2.2,(now-startTime)/1000)
        const rpm=startTime<0?0:launchRPM(t)+(t>=1.8?Math.sin(elapsed*5)*22:0),phase=startTime<0?'ENGINE OFF':launchPhase(t)
        audio.update(rpm,0,0,0,startTime<0,0,launchPhase(t))
        if(now-lastTelemetry>120&&(startTime>=0||lastTelemetry===0)){setEngine({rpm:Math.round(rpm),phase});lastTelemetry=now}
        model.body.position.y=(currentVehicle.current?.rideHeight??0)+(motion&&rpm>0?Math.sin(elapsed*38)*.0025:0)
        model.brakeMaterial.emissiveIntensity=t>0&&t<.35?.8:.3
      }
      if(imported&&imported.visible!==lastVisible){lastVisible=imported.visible;dirty=true;renderer.shadowMap.needsUpdate=true}
      const target=.80+drag.current.angle+(motion&&!drag.current.active?Math.sin(elapsed*.11)*.21:0)
      const orbit=motion&&Number.isFinite(lastOrbit)?lastOrbit+(target-lastOrbit)*(1-Math.exp(-dt*19)):target
      if(!dirty&&!motion&&orbit===lastOrbit&&startTime<0)return
      // Move the camera, not the car: tire contact and its cached shadow stay stable.
      camera.position.set(framing.center.x-Math.sin(orbit)*distance*Math.cos(.26),framing.center.y+Math.sin(.26)*distance,framing.center.z-Math.cos(orbit)*distance*Math.cos(.26));camera.lookAt(framing.center)
      workshop?.update(elapsed,motion,camera.position,framing.center,Math.hypot(framing.size.x,framing.size.z)*.5+.35)
      heritageBackdrop.visible=camera.position.z-framing.center.z<-Math.abs(camera.position.x-framing.center.x)*.35
      renderer.render(scene,camera)
      dirty=false;lastOrbit=orbit
    }
    frame=requestAnimationFrame(loop)
    return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);audio.dispose();previewModel.current=null;toggleEngine.current=()=>{};refreshPresentation.current=()=>{};observer.disconnect();scene.environment=null;reflection.dispose();disposeObject(scene);key.shadow.dispose();renderer.dispose();renderer.domElement.remove()}
  },[id,color,reducedMotion,heritage,showroom])
  useEffect(()=>{if(appearance)previewModel.current?.setAppearance(appearance);refreshPresentation.current()},[JSON.stringify(appearance),vehicle?.rideHeight])
  return <div tabIndex={0} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();drag.current.angle+=e.key==='ArrowLeft'?-.2:.2}}} onPointerDown={e=>{if((e.target as HTMLElement).closest('button'))return;drag.current.active=true;drag.current.x=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(drag.current.active){drag.current.angle+=(e.clientX-drag.current.x)*.008;drag.current.x=e.clientX}}} onPointerUp={()=>{drag.current.active=false}} onPointerCancel={()=>{drag.current.active=false}} onLostPointerCapture={()=>{drag.current.active=false}} className={`vehicle-preview ${showroom?'showroom-preview':''}`} role="group" aria-label={`3D showroom of ${getVehicle(id).name}`}><div className="preview-stage" ref={mount}/>{unavailable&&<p>{getVehicle(id).name} · Preview unavailable</p>}{showroom&&<div className="garage-ignition"><button type="button" disabled={unavailable} onClick={()=>toggleEngine.current()}>{engine.phase==='ENGINE OFF'?'START ENGINE':'STOP ENGINE'}</button><output aria-live="off">{engine.phase} · {engine.rpm} RPM</output></div>}<span className="preview-caption">{heritage?'NO. 27 / THE OLD GARAGE':`${getVehicle(id).name} / ${getVehicle(id).body.toUpperCase()} · DRAG / ← → TO ROTATE` }</span></div>
}
