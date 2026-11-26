import * as THREE from 'three'
import {getVehicle} from './vehicles'
import type {Shell} from './body-shells'
import {panel,shellStrip,seam,insetExtrusion,type Vertex} from './body-surfaces'
import {vehicleDimensions} from './vehicle-dimensions'

// Original, hand-authored rally construction. All geometry is built once, then batched.
export function sculptedBody(id:string,p:Shell,parent:THREE.Group,paint:string,material:(c:string)=>THREE.MeshStandardMaterial,brake:THREE.MeshStandardMaterial,utility:boolean){
  const vehicle=getVehicle(id),classic=p.family==='box'||p.family==='classic4x4'||id==='swift-02',proto=p.family==='prototype'
  const dimensions=vehicleDimensions(vehicle),r=dimensions.radius,zRatio=dimensions.zRatio,clearance=r+.115,innerClearance=r+.085,bottom=utility?.38:.31
  const tireHalf=(utility?.145:.125)*dimensions.y/dimensions.x,lipX=.912+tireHalf+.022
  const ink=material('#172126'),rubber=material('#303637'),metal=material('#a6adb0'),bodyPaint=material(paint),glass=material('#26383b')
  const roofPaint=bodyPaint.clone();roofPaint.userData.paintRole='secondary'
  const lerp=THREE.MathUtils.lerp,clamp=THREE.MathUtils.clamp
  const line=(points:readonly Vertex[],m:THREE.Material=ink,radius=.006)=>seam(parent,points,m,radius)
  const sheet=(points:readonly Vertex[],m:THREE.Material=bodyPaint,reverse=false)=>panel(parent,points,m,reverse)
  const interp=(z:number,a:number,b:number,v1:number,v2:number)=>lerp(v1,v2,clamp((z-a)/(b-a),0,1))
  const base=(z:number)=>z<p.glassFront?interp(z,p.nose,p.glassFront,p.noseHeight,p.belt):z>p.glassRear?interp(z,p.glassRear,p.tail,p.belt,p.tailHeight):p.belt
  const width=(z:number)=>z<p.glassFront?interp(z,p.nose,p.glassFront,p.noseWidth,p.side):z>p.glassRear?interp(z,p.glassRear,p.tail,p.side,p.tailWidth):p.side
  const arch=(z:number)=>{let h=bottom;for(const axle of [-1.25,1.25]){const d=(z-axle)/zRatio;if(Math.abs(d)<clearance)h=Math.max(h,r+Math.sqrt(clearance*clearance-d*d))}return h}
  const flare=(z:number)=>Math.max(...[-1.25,1.25].map(a=>Math.max(0,1-Math.pow((z-a)/(clearance*zRatio+.18),2))))
  const shoulder=(z:number)=>Math.max(base(z),arch(z)+.045),outer=(z:number)=>lerp(width(z),lipX,flare(z))
  const stations=new Set<number>([p.nose,p.glassFront,p.glassRear,p.tail,...(p.family==='truck'?[p.glassRear+.10,p.glassRear+.12]:[])])
  for(let z=p.nose;z<p.tail;z+=.15)stations.add(z)
  for(const axle of [-1.25,1.25])for(let i=0;i<=20;i++){const z=axle+Math.cos(i*Math.PI/20)*clearance*zRatio;if(z>p.nose&&z<p.tail)stations.add(z)}
  const zs=[...stations].sort((a,b)=>a-b)
  const upper=(z:number,f:number)=>{
    const x=Math.abs(f),deck=base(z)+.027*(1-x*x)
    if(p.family==='truck'&&z>p.glassRear+.11&&x<.83){
      const floor=bottom+.24,tub=clamp((x-.5)/.18,0,1)*flare(z)
      return lerp(floor,Math.max(floor,arch(z)+.06),tub)
    }
    // Broad pressed fenders join the bonnet/deck instead of rising as thin fins.
    return lerp(deck,shoulder(z),x*x)
  }
  // Separate crowned bonnet/deck and pierced side panels: no solid wedge through the tyres.
  for(let i=1;i<zs.length;i++){
    const a=zs[i-1],b=zs[i]
    for(const side of [-1,1]){
      // Pressed side panels have a shallow convex section; arch/belt attachment
      // vertices stay fixed, preserving the repaired wheel openings and proportions.
      const flank=(z:number,t:number):Vertex=>[side*(outer(z)+Math.sin(t*Math.PI)*.012),lerp(arch(z),shoulder(z),t),z]
      for(let row=0;row<3;row++)sheet([flank(a,row/3),flank(a,(row+1)/3),flank(b,(row+1)/3),flank(b,row/3)],bodyPaint,side<0)
      if(arch(a)>bottom+.01||arch(b)>bottom+.01)sheet([[side*outer(a),arch(a),a],[side*.70,Math.min(arch(a),upper(a,.70/outer(a))-.035),a],[side*.70,Math.min(arch(b),upper(b,.70/outer(b))-.035),b],[side*outer(b),arch(b),b]],rubber,side<0)
    }
    const bed=p.family==='truck'&&a>p.glassRear+.10,xs=bed?[-1,-.90,-.84,-.82,-.66,-.5,0,.5,.66,.82,.84,.90,1]:[-1,-.88,-.58,0,.58,.88,1]
    for(let j=1;j<xs.length;j++){const l=xs[j-1],h=xs[j];sheet([[outer(a)*l,upper(a,l),a],[outer(b)*l,upper(b,l),b],[outer(b)*h,upper(b,h),b],[outer(a)*h,upper(a,h),a]],bed&&Math.abs(l)<.84&&Math.abs(h)<.84?rubber:bodyPaint)}
  }
  sheet([[-.58,bottom,p.nose],[.58,bottom,p.nose],[.58,bottom,p.tail],[-.58,bottom,p.tail]],ink)
  for(const rear of [false,true]){
    const z=rear?p.tail:p.nose,w=width(z),y=base(z)
    sheet([[-w,bottom,z],...[-1,-.88,-.58,0,.58,.88,1].map(f=>[outer(z)*f,upper(z,f),z] as Vertex),[w,bottom,z]],bodyPaint,rear)
    const bumper=insetExtrusion(parent,[[-w*.97,bottom-.04],[-w*1.04,bottom+.07],[-w*.98,y-.13],[-w*.79,y-.18],[w*.79,y-.18],[w*.98,y-.13],[w*1.04,bottom+.07],[w*.97,bottom-.04]],.09,bodyPaint,.035)
    bumper.position.z=z+(rear?-.03:-.08)
    const inletY=bottom+.16,inletW=w*(rear?.42:id==='vortex-xr'?.72:classic?.52:proto?.62:.56)
    const grille=insetExtrusion(parent,[[-inletW,inletY-.065],[-inletW*.94,inletY+.09],[inletW*.94,inletY+.09],[inletW,inletY-.065]],.018,ink,.013);grille.position.z=z+(rear?.10:-.125)
    if(!rear)for(let j=0;j<2;j++)line([[-inletW*.93,inletY-.025+j*.065,grille.position.z-.017],[inletW*.93,inletY-.025+j*.065,grille.position.z-.017]],metal,.004)
    if(!rear&&!proto){const upperGrille=insetExtrusion(parent,[[-w*.45,y-.145],[-w*.42,y-.075],[w*.42,y-.075],[w*.45,y-.145]],.016,ink,.006);upperGrille.position.z=z-.075}
    if(!utility||rear){const splitter=insetExtrusion(parent,[[-w*1.01,bottom-.035],[-w*1.025,bottom],[w*1.025,bottom],[w*1.01,bottom-.035]],.12,rubber,.008);splitter.position.z=z+(rear?-.025:-.07)}
    if(!rear&&(proto||p.family==='sedan'))for(const side of [-1,1]){const vent=insetExtrusion(parent,[[-.07,-.04],[-.075,.06],[.07,.06],[.075,-.04]],.018,ink,.006);vent.position.set(side*w*.81,bottom+.17,z-.12)}
  }
  // Rolled fender lips and wheel-well returns share the same tyre clearance profile.
  for(const side of [-1,1])for(const axle of [-1.25,1.25]){
    const rings:Vertex[][]=[]
    for(let i=0;i<=20;i++){
      const a=Math.PI*i/20,s=Math.sin(a),c=Math.cos(a),z=axle+c*clearance*zRatio
      // The final edge is exactly the pierced body's edge, not a second,
      // larger-radius ring floating above and beyond the fender surface.
      const innerZ=axle+c*innerClearance*zRatio,middleZ=axle+c*(innerClearance+.012)*zRatio
      const ring:Vertex[]=[[side*(outer(innerZ)-.012),r+s*innerClearance,innerZ],[side*(outer(middleZ)+.003),r+s*(innerClearance+.012),middleZ],[side*outer(z),r+s*clearance,z]]
      rings.push(side>0?ring:ring.reverse())
    }
    shellStrip(parent,rings,p.family==='classic4x4'?rubber:bodyPaint,false).name='sculpted-wheel-arch'
    if(!proto&&(p.family!=='gt'||axle>0)){
      const x0=.912-tireHalf,x1=.912+tireHalf,z=axle+(r+.07)*zRatio
      const points:Vertex[]=[[side*x0,utility?.22:.18,z],[side*x1,utility?.22:.18,z],[side*x1,r+.18,z],[side*x0,r+.18,z]]
      sheet(points,rubber);sheet(points,rubber,true)
    }
  }
  // One cabin envelope. Roof, screens and solid A/B/C pillars share vertices;
  // glass is an inset patch of that envelope, not a floating independent pane.
  const roofY=(f:number,z:number)=>{
    const x=Math.abs(f),crown=Math.sin(clamp((z-p.roofFront)/(p.roofRear-p.roofFront),0,1)*Math.PI)*.025
    return p.roof+(x<.83?lerp(.065+crown,.039+crown,x/.83):lerp(.039+crown,0,(x-.83)/.17))
  }
  const roofRings:Vertex[][]=[]
  for(let i=0;i<=10;i++){const z=lerp(p.roofFront,p.roofRear,i/10);roofRings.push([1,.92,.83,.5,0,-.5,-.83,-.92,-1].map(f=>[p.roofWidth*f,roofY(f,z),z] as Vertex))}
  shellStrip(parent,roofRings,roofPaint,false).name='body-roof'
  for(const rear of [false,true]){
    const roofZ=rear?p.roofRear:p.roofFront,baseZ=rear?p.glassRear:p.glassFront,us=[-1,-.83,0,.83,1],vs=[0,.09,.45,.90,1]
    const point=(f:number,t:number):Vertex=>[f*lerp(p.side,p.roofWidth,t),lerp(upper(baseZ,f*p.side/outer(baseZ)),roofY(f,roofZ),t),lerp(baseZ,roofZ,t)]
    for(let i=1;i<vs.length;i++)for(let j=1;j<us.length;j++){
      const border=i===1||i===vs.length-1||j===1||j===us.length-1
      sheet([point(us[j-1],vs[i-1]),point(us[j],vs[i-1]),point(us[j],vs[i]),point(us[j-1],vs[i])],border?bodyPaint:glass,!rear).name=border?'cabin-screen-frame':'cabin-glass'
    }
  }
  for(const side of [-1,1]){
    const splits=p.family==='sedan'||id==='overland-80'?[0,.54,.85,1]:[0,.64,1],us=[0,.07]
    for(const split of splits.slice(1,-1))us.push(split-.023,split+.023)
    us.push(.92,1)
    const vs=[0,.12,.90,1],point=(u:number,v:number):Vertex=>{
      const baseZ=lerp(p.glassFront,p.glassRear,u),topZ=lerp(p.roofFront,p.roofRear,u)
      return [side*lerp(p.side,p.roofWidth,v),lerp(upper(baseZ,p.side/outer(baseZ)),roofY(1,topZ),v),lerp(baseZ,topZ,v)]
    }
    for(let i=1;i<us.length;i++)for(let j=1;j<vs.length;j++){
      const border=i%2===1||j!==2,points=[point(us[i-1],vs[j-1]),point(us[i-1],vs[j]),point(us[i],vs[j]),point(us[i],vs[j-1])]
      sheet(points,border?bodyPaint:glass,side<0).name=border?'cabin-side-frame':'cabin-glass'
      if(!border)line([...points,points[0]],ink,.007)
    }
    line([[side*p.side,p.belt+.005,p.glassFront],[side*p.side,p.belt+.005,p.glassRear]],metal,.009)
    const front=Math.max(p.glassFront+.10,-1.25+clearance*zRatio+.055),back=Math.min(p.glassRear-.10,1.25-clearance*zRatio-.055),low=bottom+.12
    const edge=(z:number,y:number):Vertex=>[side*(outer(z)+.014),y,z]
    line([edge(front,p.belt-.025),edge(front+.04,low+.04),edge(front+.1,low),edge(back-.06,low),edge(back,low+.06),edge(back,p.belt-.025)],ink,.004)
    line([edge(back-.23,p.belt-.12),edge(back-.08,p.belt-.12)],metal,.011)
    line([edge(front+.07,bottom+.035),edge(back-.07,bottom+.035)],rubber,.018)
    line([[side*p.side,p.belt+.06,p.glassFront+.13],[side*(p.side+.15),p.belt+.1,p.glassFront+.16]],ink,.018)
    const mirror=insetExtrusion(parent,[[-.11,-.045],[-.13,.04],[-.07,.073],[.1,.065],[.14,-.014],[.09,-.05]],.13,bodyPaint,.025);mirror.rotation.y=side*Math.PI/2;mirror.position.set(side*(p.side+.13),p.belt+.13,p.glassFront+.17)
    const reflection=sheet([[-.09,-.03,.15],[-.085,.043,.15],[.09,.035,.15],[.105,-.02,.15]],metal);reflection.position.copy(mirror.position);reflection.rotation.copy(mirror.rotation)
    const a=p.nose+.09,b=p.glassFront-.10,ax=side*width(a)*.72,bx=side*width(b)*.72
    line([[ax,upper(a,ax/outer(a))+.007,a],[bx,upper(b,bx/outer(b))+.007,b]],ink,.004)
    line([[side*.13,p.belt+.038,p.glassFront+.035],[side*.5,p.belt+.13,p.glassFront+.12]],ink,.009)
  }
  if(id==='spec-01'||id==='vortex-xr'||p.family==='heavy'){
    const z=(p.nose+p.glassFront)/2+.16,y=base(z)+.018,w=id==='vortex-xr'?.31:.25,scoop=insetExtrusion(parent,[[-w,0],[-w*.8,.09],[w*.8,.09],[w,0]],.36,bodyPaint,.013);scoop.position.set(0,y,z)
    sheet([[-w*.76,y+.014,z-.015],[-w*.70,y+.064,z-.015],[w*.70,y+.064,z-.015],[w*.76,y+.014,z-.015]],ink)
  }else if(p.family==='gt'||proto){for(const side of [-1,1])for(let i=0;i<4;i++){const z=p.glassRear+.04+i*.065;if(z<p.tail-.12)line([[side*.21,base(z)+.033,z],[side*.54,base(z)+.027,z]],ink,.013)}}
  if(['spec-01','falcon-rs4','vortex-xr','strada-hf','apex-04'].includes(id)){const intake=insetExtrusion(parent,[[-.15,0],[-.12,.045],[.12,.045],[.15,0]],.20,roofPaint,.007);intake.position.set(0,p.roof+.071,p.roofFront+.18);sheet([[-.105,p.roof+.079,p.roofFront+.17],[-.1,p.roof+.106,p.roofFront+.17],[.1,p.roof+.106,p.roofFront+.17],[.105,p.roof+.079,p.roofFront+.17]],ink)}
  const lamps=material('#eee8d2');lamps.emissive.set('#fff0ce');lamps.emissiveIntensity=.32
  for(const side of [-1,1]){
    const z=p.nose-.041,y=p.noseHeight-.07
    if(id==='overland-80'){
      for(const shift of [-.09,.09]){const lens=new THREE.Mesh(new THREE.SphereGeometry(.095,12,6),lamps);lens.scale.z=.32;lens.position.set(side*p.noseWidth*.72+shift,y+.015,z-.045);parent.add(lens)}
    }else if(id==='raven-911r'||p.family==='classic4x4'){
      const x=side*p.noseWidth*.78,bezel=new THREE.Mesh(new THREE.SphereGeometry(.155,16,8),metal);bezel.scale.set(1,1.08,.37);bezel.position.set(x,y+.04,z-.015);parent.add(bezel)
      const lens=new THREE.Mesh(new THREE.SphereGeometry(.13,16,8),lamps);lens.scale.set(1,1.08,.3);lens.position.set(x,y+.04,z-.06);parent.add(lens)
    }else{
      const w=classic?.28:proto?.38:id==='vortex-xr'?.38:id==='ridgeback-x'?.34:.30,h=classic?.16:proto?.065:id==='raptor-gt'?.085:utility?.19:id==='titan-grx'?.17:.135
      const outline:readonly (readonly [number,number])[]=classic?[[-w/2,-h/2],[-w/2,h/2],[w/2,h/2],[w/2,-h/2]]:[[-w*.6,-h*.5],[-w*.5,h*.55],[w*.48,h*.34],[w*.58,-h*.22]]
      const housing=insetExtrusion(parent,outline,.045,ink,.024);housing.position.set(side*p.noseWidth*.72,y,z-.01)
      const lens=insetExtrusion(parent,outline.map(([x,yy])=>[x*.87,yy*.76] as const),.015,lamps,.008);lens.position.set(housing.position.x,y,z-.035)
      for(const d of [-.075,.075])line([[housing.position.x+d,y-h*.25,z-.049],[housing.position.x+d,y+h*.28,z-.049]],metal,.004)
    }
    const h=utility?.22:.075,tailLamp=insetExtrusion(parent,[[-.16,-h/2],[-.14,h/2],[.14,h/2],[.16,-h/2]],.025,brake,.015);tailLamp.position.set(side*p.tailWidth*.74,p.tailHeight-.09,p.tail+.02)
    line([[side*p.tailWidth*.74-.105,p.tailHeight-.084,p.tail+.052],[side*p.tailWidth*.74+.105,p.tailHeight-.084,p.tail+.052]],lamps,.009)
  }
  // Lightweight seat/cage silhouettes for exterior glazing, separate from the live cockpit.
  for(const side of [-1,1]){
    const seatBase=p.belt-.19,seatHeight=Math.min(.55,p.roof-seatBase-.15),seatMat=material('#414b4d')
    const seat=insetExtrusion(parent,[[-.17,0],[-.21,seatHeight*.55],[-.13,seatHeight],[.13,seatHeight],[.21,seatHeight*.55],[.17,0]],.075,seatMat,.018);seat.position.set(side*p.roofWidth*.49,seatBase,(p.roofFront+p.roofRear)/2+.20)
    line([[side*p.roofWidth*.9,p.belt+.04,p.glassRear-.05],[side*p.roofWidth*.9,p.roof-.075,p.roofRear-.06],[side*p.roofWidth*.9,p.roof-.075,p.roofFront+.06]],metal,.018)
  }
  const dash=new THREE.Mesh(new THREE.BoxGeometry(p.roofWidth*1.64,.13,.23),material('#384245'));dash.position.set(0,p.belt+.005,p.glassFront+.18);parent.add(dash)
  const outsideWheel=new THREE.Mesh(new THREE.TorusGeometry(.14,.014,5,16),ink);outsideWheel.position.set(-p.roofWidth*.48,p.belt+.09,p.glassFront+.37);outsideWheel.rotation.x=-.36;parent.add(outsideWheel)
  if(p.wing){
    const roofSpoiler=p.family==='hatch'||id==='strada-hf',height=roofSpoiler?p.roof+.1:p.wing,root=roofSpoiler?p.roof:p.tailHeight
    const w=roofSpoiler?p.roofWidth+.13:proto?1.17:p.family==='box'?1.02:.96,z=roofSpoiler?p.roofRear-.065:p.tail-.12,rings:Vertex[][]=[]
    for(const x of [-w,w])rings.push([[x,height-.015,z-.16],[x,height+.044,z-.1],[x,height+.028,z+.13],[x,height-.025,z+.16]])
    shellStrip(parent,rings,rubber)
    for(const x of [-.58,.58]){const attachment=roofSpoiler?roofY(x/p.roofWidth,z):upper(z,x/outer(z)),support=insetExtrusion(parent,[[-.055,0],[-.035,height-attachment-.015],[.055,height-attachment-.015],[.035,0]],.1,metal,.005);support.position.set(x,attachment,z-.03)}
    for(const side of [-1,1]){const points:Vertex[]=[[side*w,height-.05,z-.18],[side*w,height+.065,z-.12],[side*w,height+.065,z+.19],[side*w,height-.05,z+.19]];sheet(points);sheet(points,bodyPaint,true)}
  }
  if(p.family==='truck'){
    for(const side of [-1,1]){line([[side*p.side,p.belt+.06,p.glassRear+.08],[side*p.tailWidth,p.tailHeight+.08,p.tail]],metal,.038);line([[side*.63,p.roof-.1,p.roofRear+.03],[side*.68,p.tailHeight+.09,p.tail-.22]],metal,.035);line([[side*.65,bottom+.22,p.glassRear+.15],[side*.65,bottom+.22,p.tail-.12]],rubber,.035)}
    sheet([[-p.tailWidth,bottom+.17,p.tail-.025],[-p.tailWidth,p.tailHeight,p.tail-.025],[p.tailWidth,p.tailHeight,p.tail-.025],[p.tailWidth,bottom+.17,p.tail-.025]],ink,true)
  }
  if(p.family==='classic4x4'){
    const mount=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.24,8),metal);mount.rotation.x=Math.PI/2;mount.position.set(.16,p.belt-.06,p.tail+.12);parent.add(mount)
    const spare=new THREE.Mesh(new THREE.TorusGeometry(.32,.115,6,20),rubber);spare.position.set(.16,p.belt-.06,p.tail+.22);parent.add(spare)
    const hub=new THREE.Mesh(new THREE.CircleGeometry(.2,12),metal);hub.position.set(.16,p.belt-.06,p.tail+.31);parent.add(hub)
    for(const side of [-1,1]){line([[side*p.roofWidth,p.roof+.14,p.roofFront],[side*p.roofWidth,p.roof+.14,p.roofRear]],metal,.025);for(const z of [p.roofFront,p.roofRear])line([[side*p.roofWidth,p.roof,z],[side*p.roofWidth,p.roof+.14,z]],metal,.025)}
    for(let i=0;i<4;i++){const z=lerp(p.roofFront,p.roofRear,i/3);line([[-p.roofWidth,p.roof+.14,z],[p.roofWidth,p.roof+.14,z]],rubber,.018)}
  }
  if(proto)for(const side of [-1,1]){
    sheet([[side*.78,.4,-.55],[side*.98,.44,-.25],[side*.98,.70,.7],[side*.77,.61,.57]],ink,side<0)
    const fin:Vertex[]=[[side*.9,p.tailHeight,p.tail-.65],[side*.9,1.15,p.tail-.22],[side*.9,1.2,p.tail+.04],[side*.9,p.tailHeight,p.tail+.04]];sheet(fin);sheet(fin,bodyPaint,true)
  }
  return p
}
