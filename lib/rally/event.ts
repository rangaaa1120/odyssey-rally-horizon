import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { route, roadPoint, locateRoute, terrainHeight, type Stage } from './stages'

export const eventDistances=(stage:Stage)=>[-12,...stage.gates.filter((_,i)=>!stage.path||i%5===4||i===stage.gates.length-1),...stage.jumps]
// Reserve the roadside event strip before vegetation/rocks are placed.
export function eventClearance(stage:Stage,x:number,z:number){
  const r=locateRoute(stage,x,z)
  return r.separation<r.width/2+30&&eventDistances(stage).some(d=>Math.abs(d-r.distance)<22)
}
export class RallyEvent {
  readonly group=new THREE.Group()
  private zones:{d:number;group:THREE.Group;arms:THREE.InstancedMesh;poses:{x:number;y:number;z:number;heading:number;phase:number}[]}[]=[]
  private dummy=new THREE.Object3D()
  private elapsed=0
  private nextAnimation=0
  constructor(stage:Stage,high:boolean){
    const sectionRoute=(d:number)=>{const r=route(stage,d);return stage.path?{...r,x:0}:r}
    const mapPoint=(x:number,z:number)=>stage.path?roadPoint(stage,-z,x):{x,z,heading:0}
    const staticMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide})
    const armMaterial=new THREE.MeshStandardMaterial({color:'#e9bd90',roughness:1})
    const armGeo=new THREE.BoxGeometry(.12,.38,.12).translate(0,-.16,0)
    const box=new THREE.BoxGeometry(1,1,1).toNonIndexed(),head=new THREE.IcosahedronGeometry(1,0),cylinder=new THREE.CylinderGeometry(1,1,1,8).toNonIndexed(),roof=new THREE.ConeGeometry(1,1,4).toNonIndexed()
    const bannerMaterial=(label:string)=>{
      if(typeof document==='undefined')return new THREE.MeshBasicMaterial({color:'#192d30',side:THREE.DoubleSide})
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
      const ctx=canvas.getContext('2d')!;ctx.fillStyle='#192d30';ctx.fillRect(0,0,512,128);ctx.fillStyle='#e3b65e';ctx.fillRect(0,112,512,16);ctx.fillStyle='#f7f0dc';ctx.font='bold 45px sans-serif';ctx.textAlign='center';ctx.fillText(label,256,62);ctx.font='17px sans-serif';ctx.fillText('ODYSSEY  /  RALLY HORIZON',256,93)
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
      return new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide})
    }
    const rallyBanner=bannerMaterial('RIDGELINE WORKS'),startBanner=bannerMaterial('STAGE START'),finishBanner=bannerMaterial('FINISH')
    const bannerGeo=new THREE.PlaneGeometry(5,1.25)
    for(const [zoneIndex,d] of eventDistances(stage).entries()){
      const group=new THREE.Group();this.group.add(group)
      const pieces:THREE.BufferGeometry[]=[],tint=new THREE.Color(),poses:{x:number;y:number;z:number;heading:number;phase:number}[]=[]
      const add=(geo:THREE.BufferGeometry,shade:string,x:number,y:number,z:number,sx:number,sy:number,sz:number,ry=0,rz=0)=>{
        const g=geo.clone(),p=mapPoint(x,z);this.dummy.position.set(p.x,y,p.z);this.dummy.rotation.set(0,ry+p.heading,rz);this.dummy.scale.set(sx,sy,sz);this.dummy.updateMatrix();g.applyMatrix4(this.dummy.matrix)
        tint.set(shade);const colors=new Float32Array(g.attributes.position.count*3);for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);g.setAttribute('color',new THREE.BufferAttribute(colors,3));pieces.push(g)
      }
      const ground=(x:number,z:number)=>{const p=mapPoint(x,z);return terrainHeight(stage,p.x,p.z)}
      const r=sectionRoute(d),start=zoneIndex===0,finish=d===stage.length
      const count=high?10:5
      for(let i=0;i<count;i++){
        const side=i%2?1:-1,nd=d+(Math.floor(i/2)-2)*2.1,nr=sectionRoute(nd),x=nr.x+side*(nr.width/2+6.3+(i%3)*.7),z=-nd,y=ground(x,z),heading=side*Math.PI/2
        const marshal=i===0,photographer=i===1,shirt=marshal?'#ed8738':['#567c91','#d6bf79','#bc6053','#dce0cf'][i%4]
        add(box,shirt,x,y+1.04,z,.42,.55,.28,heading)
        add(head,i%3?'#c99470':'#8b624b',x,y+1.49,z,.16,.19,.16)
        for(const offset of [-.12,.12])add(box,'#29383e',x,y+.39,z+offset,.15,.73,.14,heading)
        if(marshal){add(box,'#e7ddb8',x,y+1.03,z,.44,.075,.3,heading);add(box,'#64675a',x-side*.4,y+.85,z,.035,1.6,.035);add(box,'#e9c982',x-side*.65,y+1.4,z,.48,.35,.015)}
        if(photographer){add(box,'#172326',x-side*.3,y+1.4,z,.22,.17,.28,heading);add(cylinder,'#172326',x-side*.42,y+1.4,z,.095,.1,.095);add(box,shirt,x-side*.18,y+1.23,z,.38,.13,.13);add(box,'#2c3537',x-side*.5,y+.67,z,.055,1.15,.055)}
        else if(i%3===0){add(box,shirt,x-side*.22,y+1.2,z,.3,.14,.12);add(box,'#15282d',x-side*.35,y+1.38,z,.045,.19,.11)}
        else poses.push({x:x-side*.16,y:y+1.24,z:z+.22,heading,phase:i*.91})
      }
      // Safety rails and spectator signs remain entirely beyond the drivable shoulder.
      for(const side of [-1,1]){
        for(let i=0;i<4;i++){
          const nd=d-7+i*4,nr=sectionRoute(nd),x=nr.x+side*(nr.width/2+3.8),z=-nd,y=ground(x,z)
          add(box,'#e7d8ac',x,y+.8,z,.07,.08,4)
          add(box,'#777c70',x,y+.5,z,.06,1,.06)
          if(i===0||i===3){add(roof,'#db673e',x-side*.65,y+.26,z,.27,.52,.27,Math.PI/4);add(box,'#e4dfd1',x-side*.65,y+.2,z,.29,.055,.29)}
        }
        const x=r.x+side*(r.width/2+5),z=-d-9,y=ground(x,z)
        const banner=new THREE.Mesh(bannerGeo,rallyBanner);const bp=mapPoint(x,z);banner.position.set(bp.x,y+1.3,bp.z);banner.rotation.y=side*Math.PI/2+bp.heading;group.add(banner)
        add(box,'#59635d',x,y+.8,z-2.5,.09,1.8,.09);add(box,'#59635d',x,y+.8,z+2.5,.09,1.8,.09)
        for(let i=0;i<3;i++)for(let row=0;row<2;row++)add(cylinder,'#222c2b',x,y+.19+row*.34,z+3+i*.8,.4,.32,.4)
      }
      if(start||finish){
        const gateD=start?0:stage.length,gr=sectionRoute(gateD)
        const sign=new THREE.Mesh(bannerGeo,start?startBanner:finishBanner);const sp=mapPoint(gr.x,-gateD+.15);sign.position.set(sp.x,gr.y+5.15,sp.z);sign.rotation.y=sp.heading;sign.scale.x=Math.min(2,gr.width/5);sign.scale.y=.65;group.add(sign)
        const x=gr.x+gr.width/2+2,z=-gateD+2,y=ground(x,z)
        add(box,'#31464c',x,y+.7,z,.7,1.4,.5);add(box,'#a3d5bf',x,y+1.13,z+.26,.55,.22,.025)
        add(cylinder,'#424c48',x+1,y+.8,z,.04,1.6,.04);add(box,'#d2ddc9',x+1,y+1.6,z,.4,.24,.24)
      }
      if(start){
        const x=r.x+r.width/2+19,z=7,y=ground(x,z)
        add(roof,'#d2ac61',x,y+3.05,z,4.5,1.2,4.5,Math.PI/4)
        for(const side of [-1,1])for(const end of [-1,1])add(box,'#c1c4b7',x+side*3,y+1.3,z+end*3,.08,2.6,.08)
        add(box,'#be573e',x+1,y+.4,z,1.1,.8,.65);add(box,'#dbd4b9',x-1,y+.85,z,2,.1,.7)
        for(let i=0;i<3;i++)add(cylinder,'#242d2e',x-2,y+.2+i*.35,z+1,.45,.32,.45)
        add(box,'#425b57',x+3,y+.42,z+2,.85,.84,.65);add(box,'#252f2e',x+3,y+.89,z+2,.7,.1,.5)
        // Mechanic, support wagon and equipment are one static roadside batch.
        add(box,'#59787d',x-1,y+1.05,z+.8,.44,.58,.3);add(head,'#bc896a',x-1,y+1.48,z+.65,.17,.2,.17)
        for(const side of [-1,1])add(box,'#29383e',x-1+side*.12,y+.4,z+.8,.15,.8,.16)
        const tx=x+6,tz=z+1,ty=ground(tx,tz)
        add(box,'#ddd5be',tx,ty+.95,tz,2.1,1.25,4.4);add(box,'#567179',tx,ty+1.25,tz-1.4,1.85,.72,.65)
        add(box,'#ba6d43',tx,ty+.94,tz,2.13,.16,4.45)
        for(const side of [-1,1])for(const end of [-1,1])add(box,'#202b2b',tx+side*1.06,ty+.46,tz+end*1.4,.3,.85,.85)
      }
      const merged=mergeGeometries(pieces)!;pieces.forEach(g=>g.dispose());const scenery=new THREE.Mesh(merged,staticMaterial);scenery.receiveShadow=true;group.add(scenery)
      const arms=new THREE.InstancedMesh(armGeo,armMaterial,poses.length);arms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);arms.frustumCulled=false;group.add(arms)
      for(const pose of poses){const p=mapPoint(pose.x,pose.z);pose.x=p.x;pose.z=p.z;pose.heading+=p.heading}
      this.zones.push({d,group,arms,poses})
    }
    box.dispose();head.dispose();cylinder.dispose();roof.dispose();this.update(0,0)
  }
  update(z:number,dt:number){
    this.elapsed+=dt;const animate=this.elapsed>=this.nextAnimation;if(animate)this.nextAnimation=this.elapsed+.1
    for(const zone of this.zones){
      const distance=Math.abs(zone.d+z);zone.group.visible=distance<230
      if(!zone.group.visible||!animate)continue
      zone.poses.forEach((p,i)=>{this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.heading,2.5+Math.sin(this.elapsed*3+p.phase)*.35);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();zone.arms.setMatrixAt(i,this.dummy.matrix)});zone.arms.instanceMatrix.needsUpdate=true
    }
  }
}
