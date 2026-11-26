import * as THREE from 'three'
import {batchRigidMeshes} from './mesh-batch'
import {cockpitLoft,cockpitProfile} from './cockpit-geometry'
import type {Vehicle} from './vehicles'
import type {CarState} from './physics'
import type {BodyFamily} from './body-shells'
import {surfaceTextures} from './surface-materials'

// A shared, render-only cockpit. No duplicate engine, transmission or speed state.
export function buildCockpit(interior:THREE.Group,v:Vehicle,family:BodyFamily,paint:string,importedCabin=false){
  const classic=family==='box'||family==='classic4x4',rugged=family==='heavy'||family==='truck'||family==='classic4x4',prototype=family==='prototype'
  const mats=new Map<string,THREE.MeshStandardMaterial>()
  const upholstery=surfaceTextures('fabric',64,'low')
  const mat=(c:string)=>{if(!mats.has(c))mats.set(c,new THREE.MeshStandardMaterial({color:c,...upholstery,bumpScale:.004,transparent:false,depthWrite:true,roughness:c==='#a8b5ad'?.4:.86,metalness:c==='#a8b5ad'?.65:0,envMapIntensity:.25}));return mats.get(c)!}
  const box=(parent:THREE.Object3D,w:number,h:number,d:number,c:string,x:number,y:number,z:number)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);parent.add(m);return m
  }
  const shaped=(geometry:THREE.BufferGeometry,c:string,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,mat(c));mesh.position.set(x,y,z);interior.add(mesh);return mesh
  }
  const tube=(a:THREE.Vector3,b:THREE.Vector3,r:number,c:string)=>{
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,a.distanceTo(b),6),mat(c));m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());interior.add(m);return m
  }
  // Closed, opaque tub: overlap seams so suspension/camera motion cannot expose terrain.
  box(interior,1.76,.09,2.55,'#182124',0,.35,.36)
  box(interior,1.76,.74,.12,'#222c2c',0,.72,-.79)
  box(interior,1.76,1.12,.10,'#26302e',0,.95,1.59)
  box(interior,.29,.22,1.65,'#263335',.12,.49,.55)
  // Extruded, stepped dash cross-section: sloped upper cowl and lower knee panel.
  const cross=new THREE.Shape();cross.moveTo(-.72,.82);cross.lineTo(-.72,1.02);cross.lineTo(-.58,1.08);cross.lineTo(-.31,1.04);cross.lineTo(-.2,.87);cross.lineTo(-.32,.74);cross.closePath()
  const dashGeometry=new THREE.ExtrudeGeometry(cross,{depth:1.54,bevelEnabled:false,steps:1})
  // The shape's X is cabin Z, Y is height, extrusion is cabin X.
  const positions=dashGeometry.getAttribute('position')
  for(let i=0;i<positions.count;i++){const z=positions.getX(i),y=positions.getY(i),x=positions.getZ(i)-.77;positions.setXYZ(i,-x,y,z)}
  dashGeometry.computeVertexNormals()
  const dash=new THREE.Mesh(dashGeometry,mat(rugged?'#414c42':classic?'#403c34':'#252f32'));interior.add(dash)
  box(interior,1.51,.035,.025,classic?'#a8b5ad':paint,0,.9,-.18)
  shaped(cockpitLoft([[-.49,prototype?.11:.16,.4,.96],[-.25,prototype?.1:.145,.4,.88],[.06,.12,.4,.57]]),'#263335',.2)
  // Faceted instrument cowl has sloped shoulders and a shallow brow. Gauge faces
  // keep their existing location; no housing projects into the driver's sightline.
  const hoodWidth=prototype?.355:.395
  shaped(cockpitProfile([[-hoodWidth,.99],[-hoodWidth,1.19],[-hoodWidth+.065,1.29],[-.2,1.315],[.2,1.315],[hoodWidth-.065,1.29],[hoodWidth,1.19],[hoodWidth,.99]],.105,[],.009),'#172225',-.36,0,-.525)
  shaped(cockpitProfile([[-hoodWidth-.015,1.24],[-hoodWidth+.055,1.305],[-.2,1.33],[.2,1.33],[hoodWidth-.055,1.305],[hoodWidth+.015,1.24],[hoodWidth-.018,1.235],[hoodWidth-.075,1.275],[.19,1.296],[-.19,1.296],[-hoodWidth+.075,1.275],[-hoodWidth+.018,1.235]],.18,[],.005),'#303b3b',-.36,0,-.59)
  for(const x of [-.69,.06,.56]){
    box(interior,.16,.095,.045,'#111b1c',x,1.03,-.245)
    for(let slat=0;slat<3;slat++)box(interior,.135,.008,.025,'#718079',x,1.007+slat*.023,-.218)
  }
  for(let i=0;i<3;i++){
    const knob=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.035,8),mat('#a8b5ad'));knob.rotation.x=Math.PI/2;knob.position.set(.1+i*.09,.83,-.16);interior.add(knob)
  }
  box(interior,.06,.055,.03,'#cc4d34',.2,.94,-.195)
  // Folded rubber gaiter below the lever, a tapered low-poly boot with ribs.
  const boot=new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(.09,0),new THREE.Vector2(.086,.019),new THREE.Vector2(.067,.029),new THREE.Vector2(.075,.041),new THREE.Vector2(.05,.053),new THREE.Vector2(.056,.065),new THREE.Vector2(.027,.082),new THREE.Vector2(.021,.1)],8),mat('#171f21'))
  boot.position.set(.18,.52,.17);interior.add(boot)
  const stick=tube(new THREE.Vector3(.18,.52,.17),new THREE.Vector3(.18,.76,.1),.016,'#a8b5ad')
  shaped(cockpitProfile([[-.025,0],[-.038,.014],[-.032,.053],[.032,.053],[.038,.014],[.025,0]],.05,[],.008),'#20292a',stick.position.x,.764,.075)
  // Recessed pedal faces, heel plate and stamped floor ribs sit inside the sealed tub.
  shaped(cockpitProfile([[-.68,.32],[-.64,.43],[-.13,.43],[-.09,.32]],.31,[],.004),'#7b8981',0,0,-.51)
  for(let i=0;i<3;i++){
    const x=-.6+i*.16,w=i===2?.042:.054
    shaped(cockpitProfile([[-w,.41],[-w,.52],[-w*.7,.545],[w*.7,.545],[w,.52],[w,.41]],.025,[],.006),i===2?'#303b3b':'#a8b5ad',x,0,-.635)
    for(let rib=0;rib<3;rib++)box(interior,w*1.55,.008,.011,'#20292a',x,.432+rib*.035,-.602)
    tube(new THREE.Vector3(x,.48,-.66),new THREE.Vector3(x,.7,-.72),.012,'#303b3b')
  }
  for(const x of [-.66,-.52,-.38,-.24,.35,.5,.65])box(interior,.018,.017,.59,'#35413f',x,.405,.15)
  // Roll cage, window seals and pillars leave the forward sightline open.
  for(const side of [-1,1]){
    if(!importedCabin){
    tube(new THREE.Vector3(side*.77,.87,-.61),new THREE.Vector3(side*.67,1.73,.04),.033,'#a8b5ad')
    tube(new THREE.Vector3(side*.69,1.73,.04),new THREE.Vector3(side*.72,1.73,1.45),.027,'#a8b5ad')
    tube(new THREE.Vector3(side*.72,.42,1.4),new THREE.Vector3(side*.72,1.73,1.4),.03,'#a8b5ad')
    tube(new THREE.Vector3(side*.68,1.68,.2),new THREE.Vector3(side*.71,1.68,.94),.043,'#303b3b')
    tube(new THREE.Vector3(side*.72,1.05,1.4),new THREE.Vector3(side*.72,1.53,1.4),.046,'#303b3b')
    const gusset=shaped(cockpitProfile([[.0,0],[.0,.21],[.2,.21]],.015,[],.002),'#718079',side*.71,1.43,1.26)
    gusset.rotation.y=side*Math.PI/2
    tube(new THREE.Vector3(side*.8,.87,-.61),new THREE.Vector3(side*.7,1.73,.04),.035,paint)
    }
    box(interior,.13,.72,2.45,'#27332f',side*.82,.68,.37)
    box(interior,.035,.04,.28,'#a8b5ad',side*.756,.97,.26)
    const seatStart=interior.children.length
    const seatX=side*.36,seatColor=classic?'#343833':rugged?'#34423a':'#263338'
    // One sculpted shell with shoulder wings, a narrowed neck and integral
    // headrest. The two shoulder-belt apertures are real cut-outs, not dark decals.
    const seatBack=cockpitProfile([[-.19,.6],[-.22,.73],[-.225,1.05],[-.27,1.16],[-.24,1.3],[-.16,1.33],[-.145,1.48],[-.09,1.53],[.09,1.53],[.145,1.48],[.16,1.33],[.24,1.3],[.27,1.16],[.225,1.05],[.22,.73],[.19,.6]],.055,[
      [[-.153,1.203],[-.066,1.203],[-.066,1.25],[-.153,1.25]],
      [[.066,1.203],[.153,1.203],[.153,1.25],[.066,1.25]],
    ],.012)
    const seatPositions=seatBack.getAttribute('position')
    for(let i=0;i<seatPositions.count;i++)seatPositions.setZ(i,seatPositions.getZ(i)+(seatPositions.getY(i)-.7)*.14)
    seatBack.computeVertexNormals();shaped(seatBack,seatColor,seatX,0,1.13)
    shaped(cockpitLoft([[.71,.17,.515,.59],[.78,.205,.51,.65],[1.08,.19,.515,.6],[1.2,.16,.52,.61]]),seatColor,seatX)
    for(const pad of [
      cockpitProfile([[-.13,.72],[-.15,.8],[-.145,1.06],[-.1,1.13],[.1,1.13],[.145,1.06],[.15,.8],[.13,.72]],.025,[],.012),
      cockpitProfile([[-.105,1.345],[-.119,1.43],[-.078,1.484],[.078,1.484],[.119,1.43],[.105,1.345]],.023,[],.009),
    ]){
      const points=pad.getAttribute('position')
      for(let i=0;i<points.count;i++)points.setZ(i,points.getZ(i)+(points.getY(i)-.7)*.14)
      pad.computeVertexNormals();shaped(pad,'#202a2d',seatX,0,1.101)
    }
    for(const edge of [-1,1]){
      const bolster=cockpitProfile([[.76,.59],[.76,.68],[.87,.735],[1.08,.7],[1.14,1.09],[1.18,1.14],[1.2,.6]],.073,[],.01)
      const points=bolster.getAttribute('position')
      for(let i=0;i<points.count;i++){const z=points.getX(i),y=points.getY(i),x=points.getZ(i);points.setXYZ(i,-x,y,z)}
      bolster.computeVertexNormals();shaped(bolster,'#354841',seatX+edge*.2+.036)
      const harness=box(interior,.042,.61,.016,'#c29453',seatX+edge*.092,.944,1.085);harness.rotation.z=edge*.065;harness.rotation.x=.39
      const lap=box(interior,.21,.039,.018,'#c29453',seatX+edge*.106,.675,.91);lap.rotation.z=edge*.33;lap.rotation.x=-.2
      box(interior,.032,.035,.024,'#a8b5ad',seatX+edge*.104,1.185,1.19)
    }
    shaped(cockpitProfile([[-.038,-.029],[-.047,.015],[-.02,.041],[.025,.037],[.047,.005],[.029,-.032]],.026,[],.004),'#a8b5ad',seatX,.652,.868)
    if(importedCabin&&(family==='heavy'||family==='classic4x4'))for(const part of interior.children.slice(seatStart))part.position.z-=.28
    if(!importedCabin){
      box(interior,.25,.14,.09,'#202a2d',side*.99,1.08,-.62)
      box(interior,.21,.105,.012,'#739297',side*.99,1.08,-.566)
    }
  }
  if(importedCabin&&(family==='heavy'||family==='classic4x4')){
    box(interior,1.3,.12,.35,'#283630',0,.57,1.34)
    box(interior,1.3,.48,.09,'#283630',0,.86,1.53)
    for(const x of [-.4,.4])box(interior,.23,.19,.11,'#26332e',x,1.15,1.52)
  }
  if(!importedCabin){
    tube(new THREE.Vector3(-.69,1.73,.04),new THREE.Vector3(.69,1.73,.04),.028,'#a8b5ad')
    tube(new THREE.Vector3(-.72,.55,1.43),new THREE.Vector3(.72,1.65,1.43),.023,'#a8b5ad')
    box(interior,1.58,.07,1.5,paint,0,1.79,.83)
  }
  box(interior,.3,.105,.035,'#202a2d',.06,1.57,-.37)
  box(interior,.26,.075,.008,'#809b9d',.06,1.57,-.347)
  tube(new THREE.Vector3(.06,1.62,-.37),new THREE.Vector3(.06,1.77,.1),.014,'#202a2d')
  const extinguisher=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.3,8),mat('#a44333'));extinguisher.rotation.z=Math.PI/2;extinguisher.position.set(.38,.36,.57);interior.add(extinguisher)
  box(interior,.18,.03,.24,'#d3c7a7',.51,1.084,-.43) // folded route notebook, not a new navigation system
  // Wheel, hub, top marker and gloved hands share one rigid transform.
  const steeringWheel=new THREE.Group();steeringWheel.position.set(-.37,1,-.22);interior.add(steeringWheel)
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.225,.029,6,24),mat('#171f21'));steeringWheel.add(rim)
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3+Math.PI,spoke=box(steeringWheel,.045,.2,.025,'#7b8981',Math.sin(a)*.09,Math.cos(a)*.09,0);spoke.rotation.z=-a
  }
  box(steeringWheel,.12,.1,.05,'#303d3c',0,0,.022)
  box(steeringWheel,.025,.045,.061,'#eac46c',0,.222,0)
  for(const x of [-.07,.07])box(steeringWheel,.023,.023,.025,x<0?'#cd6542':'#e8d591',x,0,.038)
  tube(new THREE.Vector3(-.37,1,-.5),new THREE.Vector3(-.37,1,-.22),.048,'#263335')
  const arms:{grip:THREE.Vector3;shoulder:THREE.Vector3;elbow:THREE.Vector3;forearm:THREE.Mesh;upper:THREE.Mesh;side:number}[]=[]
  for(const side of [-1,1]){
    const hand=new THREE.Group();hand.position.set(side*.22,.025,.015);steeringWheel.add(hand)
    box(hand,.078,.105,.083,'#b9bd9f',0,0,.018)
    for(let finger=0;finger<3;finger++)box(hand,.082,.017,.045,'#556659',0,-.025+finger*.025,-.033)
    box(hand,.034,.065,.055,'#d2c7a2',-side*.036,-.023,.049)
    box(hand,.07,.04,.07,'#3f6156',0,-.068,.035)
    const forearm=new THREE.Mesh(new THREE.CylinderGeometry(.047,.058,1,6),mat('#55766a')),upper=new THREE.Mesh(new THREE.CylinderGeometry(.063,.075,1,6),mat('#435f55'));forearm.visible=false;upper.visible=false;interior.add(forearm,upper)
    arms.push({grip:new THREE.Vector3(side*.22,-.025,.06),shoulder:new THREE.Vector3(-.37+side*.22,.93,.83),elbow:new THREE.Vector3(),forearm,upper,side})
  }
  const needlePaint=mat('#efae64');needlePaint.emissive.set('#efae64');needlePaint.emissiveIntensity=.55
  const needles:THREE.Group[]=[]
  const dialMaterial=new THREE.MeshBasicMaterial({color:'#ced6bd'})
  let dialTexture:THREE.CanvasTexture|undefined
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#101c20';ctx.fillRect(0,0,512,256)
    for(let dial=0;dial<2;dial++){
      const x=128+dial*256;ctx.strokeStyle='#d6d9bd';ctx.fillStyle='#d6d9bd';ctx.lineWidth=3;ctx.textAlign='center';ctx.font='bold 19px sans-serif'
      for(let i=0;i<=8;i++){const a=-2.25+i*4.5/8;ctx.beginPath();ctx.moveTo(x+Math.sin(a)*96,128-Math.cos(a)*96);ctx.lineTo(x+Math.sin(a)*108,128-Math.cos(a)*108);ctx.stroke();ctx.fillText(String(dial===0?Math.round(v.redline/1000*i/8):i*30),x+Math.sin(a)*77,135-Math.cos(a)*77)}
      if(dial===0){ctx.strokeStyle='#e06b4a';ctx.lineWidth=9;ctx.beginPath();ctx.arc(x,128,103,.78,1.06);ctx.stroke()}
      ctx.font='bold 17px sans-serif';ctx.fillText(dial===0?'RPM x1000':'KM/H',x,190)
    }
    dialTexture=new THREE.CanvasTexture(canvas);dialTexture.colorSpace=THREE.SRGBColorSpace;dialTexture.minFilter=THREE.LinearFilter;dialTexture.generateMipmaps=false;dialMaterial.map=dialTexture
  }
  const gaugeSize=prototype?.205:classic?.275:.25
  for(let i=0;i<2;i++){
    const x=-.52+i*.31,y=1.15
    const geometry=new THREE.PlaneGeometry(gaugeSize,gaugeSize)
    const uv=geometry.getAttribute('uv');for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*.5+i*.5)
    const face=new THREE.Mesh(geometry,dialMaterial);face.position.set(x,y,-.403);interior.add(face)
    const needle=new THREE.Group();needle.position.set(x,y,-.393);interior.add(needle);needles.push(needle)
    box(needle,.011,gaugeSize*.4,.008,'#efae64',0,gaugeSize*.16,0)
    box(needle,.033,.033,.01,'#c7cbb6',0,0,.009)
  }
  let screenContext:CanvasRenderingContext2D|null=null,screenTexture:THREE.CanvasTexture|undefined
  const screenMaterial=new THREE.MeshBasicMaterial({color:'#e0ebc1'})
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=128;screenContext=canvas.getContext('2d')
    screenTexture=new THREE.CanvasTexture(canvas);screenTexture.colorSpace=THREE.SRGBColorSpace;screenTexture.minFilter=THREE.LinearFilter;screenTexture.generateMipmaps=false;screenMaterial.map=screenTexture
  }
  if(!prototype)shaped(cockpitProfile([[-.275,1.025],[-.275,1.19],[-.23,1.26],[.23,1.26],[.275,1.19],[.275,1.025]],.145,[],.009),'#172225',.37,0,-.4)
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(prototype?.6:.49,.163),screenMaterial);screen.position.set(prototype?-.36:.37,prototype?1.035:1.145,prototype?-.385:-.24);interior.add(screen)
  const warningLights:THREE.MeshBasicMaterial[]=[]
  for(let i=0;i<3;i++){
    const light=new THREE.MeshBasicMaterial({color:'#301c14'}),m=new THREE.Mesh(new THREE.CircleGeometry(.012,8),light);m.position.set(-.61+i*.065,1.29,-.39);interior.add(m);warningLights.push(light)
  }
  const driverSeat=new THREE.Object3D(),wideSeat=new THREE.Object3D()
  driverSeat.position.set(-.37,1.4,.52);wideSeat.position.set(-.24,1.41,.72);interior.add(driverSeat,wideSeat)
  const wrist=new THREE.Vector3(),direction=new THREE.Vector3(),up=new THREE.Vector3(0,1,0)
  const link=(mesh:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3)=>{direction.subVectors(b,a);mesh.scale.y=direction.length();mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(up,direction.normalize())}
  let shownSpeed=0,shownRPM=0,screenAge=1,lastText=''
  const update=(s:CarState,dt:number,visible:boolean)=>{
    for(const arm of arms){arm.forearm.visible=visible;arm.upper.visible=visible}
    if(!visible)return
    const ease=1-Math.exp(-Math.min(dt,.1)*20)
    // Physics already filters steering: don't add another lagging filter to the hands/wheel.
    steeringWheel.rotation.z=-s.steering*1.9
    for(const a of arms){
      wrist.copy(a.grip).applyQuaternion(steeringWheel.quaternion).add(steeringWheel.position)
      a.elbow.set(a.shoulder.x+a.side*.035,.78+(wrist.y-1)*.2,.4)
      link(a.forearm,a.elbow,wrist);link(a.upper,a.shoulder,a.elbow)
    }
    shownSpeed+=(Math.abs(s.speed)*3.6-shownSpeed)*ease;shownRPM+=(s.rpm-shownRPM)*ease
    needles[0].rotation.z=2.25-THREE.MathUtils.clamp(shownRPM/v.redline,0,1)*4.5
    needles[1].rotation.z=2.25-THREE.MathUtils.clamp(shownSpeed/240,0,1)*4.5
    const powered=s.engineState!=='off',gear=s.engineState!=='running'?'N':s.gear<0?'R':String(s.gear)
    dialMaterial.color.setScalar(powered?1:.26);screenMaterial.color.setScalar(powered?1:.2)
    const warn=s.condition<40?'SERVICE':s.brake>.15?'BRAKE':s.rpm>v.redline*.9?'SHIFT':''
    warningLights[0].color.set(s.engineState==='starting'?'#e9a554':'#302c1c')
    warningLights[1].color.set(s.condition<40?'#f05431':'#30231c')
    warningLights[2].color.set(s.rpm>v.redline*.9?'#f3c560':'#302c1c')
    screenAge+=dt
    if(screenContext&&screenTexture&&screenAge>=.1){
      screenAge=0;const speed=Math.round(Math.abs(s.speed)*3.6),rpm=Math.round(s.rpm/10)*10,text=speed+'|'+rpm+'|'+gear+'|'+warn+'|'+powered
      if(text!==lastText){
        lastText=text;const c=screenContext;c.fillStyle='#102020';c.fillRect(0,0,384,128)
        c.fillStyle=classic?'#e6ce98':'#c6e7c7';c.textAlign='left';c.font='bold 67px monospace';c.fillText(String(speed).padStart(3,'0'),12,76);c.font='bold 20px sans-serif';c.fillText('KM/H',144,75)
        c.font='bold 74px monospace';c.fillText(gear,286,78);c.font='16px sans-serif';c.fillText('GEAR',276,105)
        c.font='bold 21px monospace';c.fillText(rpm+' RPM',12,111);c.fillStyle='#edb66b';c.font='bold 17px sans-serif';c.fillText(warn,156,111)
        screenTexture.needsUpdate=true
      }
    }
  }
  batchRigidMeshes(interior,new Set(arms.flatMap(a=>[a.forearm,a.upper])))
  steeringWheel.children.filter(o=>o instanceof THREE.Group).forEach(o=>batchRigidMeshes(o))
  batchRigidMeshes(steeringWheel)
  return {steeringWheel,needles,driverSeat,wideSeat,update}
}
