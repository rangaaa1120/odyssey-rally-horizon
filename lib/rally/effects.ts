import * as THREE from 'three'
import { roadPoint, route, terrainHeight, type Stage } from './stages'
import { nearestRoad } from './open-world-data'

const detailRandom=(seed:number)=>{const value=Math.sin(seed*127.1+311.7)*43758.5453;return value-Math.floor(value)}
import type { CarState } from './physics'

// Fixed-size pools, reused for the whole stage. One draw call per effect.
export class RallyEffects {
  readonly group = new THREE.Group()
  private dust: THREE.Points
  private marks: THREE.InstancedMesh
  private weather: THREE.LineSegments | THREE.Points | null = null
  private positions: Float32Array
  private colors: Float32Array
  private life: Float32Array
  private velocity: Float32Array
  private cursor=0
  private markCursor=0
  private exhaustArmed=false
  private emission=0
  private markDistance=0
  private elapsed=0
  private dummy=new THREE.Object3D()
  private tint=new THREE.Color()
  private markNormal=new THREE.Vector3()
  private markForward=new THREE.Vector3()
  private markRight=new THREE.Vector3()
  private markBasis=new THREE.Matrix4()
  private puddles:THREE.InstancedMesh|null=null
  private puddleCenter=new THREE.Vector2(Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY)
  private puddleNormal=new THREE.Vector3()
  private puddleForward=new THREE.Vector3()
  private puddleRight=new THREE.Vector3()
  private puddleBasis=new THREE.Matrix4()
  constructor(private stage:Stage, high:boolean){
    const count=high?180:80
    this.positions=new Float32Array(count*3);this.positions.fill(-10000)
    this.colors=new Float32Array(count*3);this.life=new Float32Array(count);this.velocity=new Float32Array(count*3)
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.BufferAttribute(this.positions,3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('color',new THREE.BufferAttribute(this.colors,3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aLife',new THREE.BufferAttribute(this.life,1).setUsage(THREE.DynamicDrawUsage))
    const material=new THREE.PointsMaterial({size:.7,vertexColors:true,transparent:true,opacity:.38,depthWrite:false})
    material.onBeforeCompile=shader=>{shader.vertexShader='attribute float aLife; varying float vLife;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLife=aLife;');shader.fragmentShader='varying float vLife;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', 'float radius=length(gl_PointCoord-vec2(.5)); diffuseColor.a*=vLife*(1.-smoothstep(.08,.5,radius)); if(diffuseColor.a<.01) discard;\n#include <opaque_fragment>')}
    this.dust=new THREE.Points(geometry,material);this.dust.frustumCulled=false;this.group.add(this.dust)
    this.marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.26,1.1),new THREE.MeshBasicMaterial({color:'#302b22',transparent:true,opacity:.24,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),high?220:90)
    this.marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.marks.frustumCulled=false
    this.dummy.scale.setScalar(0);this.dummy.updateMatrix();for(let i=0;i<this.marks.count;i++)this.marks.setMatrixAt(i,this.dummy.matrix)
    this.group.add(this.marks)
    if(stage.rain){
      const puddleGeometry=new THREE.CircleGeometry(1,10);puddleGeometry.rotateX(-Math.PI/2)
      const puddleMaterial=new THREE.MeshStandardMaterial({color:'#a2b5b6',roughness:.24,metalness:.06,transparent:true,opacity:.34,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:THREE.DoubleSide})
      this.puddles=new THREE.InstancedMesh(puddleGeometry,puddleMaterial,high?36:18);this.puddles.name='rain-road-puddles';this.puddles.frustumCulled=false
      this.dummy.scale.setScalar(0);this.dummy.updateMatrix();for(let i=0;i<this.puddles.count;i++)this.puddles.setMatrixAt(i,this.dummy.matrix)
      this.puddles.instanceMatrix.needsUpdate=true;this.group.add(this.puddles)
      if(!stage.openWorld)this.placeStagePuddles()
    }
    const heavyRain=stage.weather==='HEAVY_RAIN',rain=heavyRain||stage.weather==='RAIN', ambient=stage.weather==='DUST'||stage.weather==='MIST'
    if(rain||ambient){
      const count=high?(heavyRain?440:rain?300:85):(heavyRain?180:rain?120:35),p=new Float32Array(count*(rain?6:3))
      for(let i=0;i<count;i++){const j=i*(rain?6:3);p[j]=Math.random()*50-25;p[j+1]=Math.random()*24;p[j+2]=Math.random()*50-25;if(rain){p[j+3]=p[j]+.12;p[j+4]=p[j+1]+.9;p[j+5]=p[j+2]}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3).setUsage(THREE.DynamicDrawUsage))
      this.weather=rain?new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:heavyRain?'#c3d6e2':'#c7dce0',transparent:true,opacity:heavyRain?.5:.34,depthWrite:false})):new THREE.Points(g,new THREE.PointsMaterial({color:stage.weather==='DUST'?'#d8b684':'#d2e4d7',size:stage.weather==='DUST'?.13:.08,transparent:true,opacity:.4,depthWrite:false}))
      this.weather.frustumCulled=false;this.group.add(this.weather)
    }
  }
  reset(){this.exhaustArmed=false;this.life.fill(0);this.positions.fill(-10000);this.dummy.scale.setScalar(0);this.dummy.updateMatrix();for(let i=0;i<this.marks.count;i++)this.marks.setMatrixAt(i,this.dummy.matrix);this.marks.instanceMatrix.needsUpdate=true;this.emission=0;this.markDistance=0}
  update(s:CarState,dt:number,braking:boolean){
    if(dt<=0)return
    if(this.puddles&&this.stage.openWorld&&(s.x-this.puddleCenter.x)**2+(s.z-this.puddleCenter.y)**2>75**2)this.placeOpenWorldPuddles(s.x,s.z)
    this.elapsed+=dt
    const mud=s.surface==='mud',wet=mud||this.stage.rain,speed=Math.abs(s.speed),sin=Math.sin(s.heading),cos=Math.cos(s.heading)
    this.tint.set(mud?'#736555':wet?'#b0c8cc':s.surface==='tarmac'?'#afbbb9':this.stage.biome==='desert'?'#cba16b':'#b8ac8a')
    ;(this.dust.material as THREE.PointsMaterial).size=wet?.38:.8
    this.emission+=s.grounded&&(speed>3||s.wheelspin>.1)?dt*Math.min(65,(s.surface==='tarmac'&&!wet?Math.max(0,s.slip-1)*5:speed*(wet?1:1.8))+s.wheelspin*35):0
    while(this.emission>=1){
      this.emission--;const i=this.cursor++%this.life.length,j=i*3,side=i%2?1:-1
      this.positions[j]=s.x+sin*1.3+cos*side*.9;this.positions[j+2]=s.z+cos*1.3-sin*side*.9;this.positions[j+1]=terrainHeight(this.stage,this.positions[j],this.positions[j+2])+.25
      this.velocity[j]=sin*(2+speed*.1)+(Math.random()-.5)*2;this.velocity[j+1]=wet?2.5:.7;this.velocity[j+2]=cos*(2+speed*.1)
      this.colors[j]=this.tint.r;this.colors[j+1]=this.tint.g;this.colors[j+2]=this.tint.b
      this.life[i]=1
    }
    // One short overrun puff uses the existing particle pool and its draw call.
    if(s.throttle>.65&&s.rpm>3200)this.exhaustArmed=true
    if(s.throttle<.23&&this.exhaustArmed){
      this.exhaustArmed=false
      if(speed>7&&s.rpm>2500){
        const i=this.cursor++%this.life.length,j=i*3
        this.positions[j]=s.x+sin*1.95+cos*.46;this.positions[j+1]=s.y+.4;this.positions[j+2]=s.z+cos*1.95-sin*.46
        this.velocity[j]=sin*2;this.velocity[j+1]=.8;this.velocity[j+2]=cos*2
        this.colors[j]=.58;this.colors[j+1]=.55;this.colors[j+2]=.50;this.life[i]=.32
      }
    }
    const dustDrag=Math.exp(-dt*1.6)
    for(let i=0;i<this.life.length;i++){
      const j=i*3;if(this.life[i]<=0)continue
      this.life[i]=Math.max(0,this.life[i]-dt*(wet?2:.65))
      if(!this.life[i]){this.positions[j+1]=-10000;continue}
      for(let k=0;k<3;k++)this.positions[j+k]+=this.velocity[j+k]*dt
      if(wet)this.velocity[j+1]-=dt*7
      else {this.velocity[j]*=dustDrag;this.velocity[j+2]*=dustDrag}
    }
    this.dust.geometry.attributes.position.needsUpdate=true;this.dust.geometry.attributes.color.needsUpdate=true;this.dust.geometry.attributes.aLife.needsUpdate=true
    this.markDistance+=s.grounded&&speed>4&&(s.slip>.8||braking)?speed*dt:0
    if(this.markDistance>1){this.markDistance=0;for(const side of [-1,1]){
      const x=s.x+sin*1.2+cos*side*.85,z=s.z+cos*1.2-sin*side*.85
      // Fit the decal to the actual contact surface, not the sprung body angle.
      const h=terrainHeight(this.stage,x,z),dx=(terrainHeight(this.stage,x+.2,z)-terrainHeight(this.stage,x-.2,z))/.4,dz=(terrainHeight(this.stage,x,z+.2)-terrainHeight(this.stage,x,z-.2))/.4
      this.markNormal.set(-dx,1,-dz).normalize();this.markForward.set(sin,dx*sin+dz*cos,cos).normalize();this.markRight.crossVectors(this.markForward,this.markNormal).normalize()
      this.markBasis.makeBasis(this.markRight,this.markForward,this.markNormal)
      this.dummy.position.set(x,h+.045,z);this.dummy.quaternion.setFromRotationMatrix(this.markBasis);this.dummy.scale.set(1,1,1);this.dummy.updateMatrix();this.marks.setMatrixAt(this.markCursor++%this.marks.count,this.dummy.matrix)
    }this.marks.instanceMatrix.needsUpdate=true}
    if(this.weather){
      this.weather.position.set(s.x,s.y,s.z);const p=this.weather.geometry.attributes.position,rain=this.stage.rain,fall=rain?(this.stage.weather==='HEAVY_RAIN'?-28:-20):.25,drop=rain?(this.stage.weather==='HEAVY_RAIN'?1.25:.9):0
      for(let i=0;i<p.count;i+=rain?2:1){let y=p.getY(i)+fall*dt;if(y<0)y+=24;if(y>24)y-=24;p.setY(i,y);if(rain)p.setY(i+1,y+drop);else p.setX(i,((p.getX(i)+25+dt*1.2)%50)-25)}p.needsUpdate=true
    }
  }

  private placePuddle(index:number,x:number,z:number,tx:number,tz:number,seed:number){
    if(!this.puddles)return
    const slopeX=(terrainHeight(this.stage,x+.5,z)-terrainHeight(this.stage,x-.5,z)),slopeZ=(terrainHeight(this.stage,x,z+.5)-terrainHeight(this.stage,x,z-.5))
    this.puddleNormal.set(-slopeX,1,-slopeZ).normalize();this.puddleForward.set(tx,slopeX*tx+slopeZ*tz,tz).normalize();this.puddleRight.crossVectors(this.puddleForward,this.puddleNormal).normalize()
    this.puddleBasis.makeBasis(this.puddleRight,this.puddleForward,this.puddleNormal);this.dummy.position.set(x,terrainHeight(this.stage,x,z)+.075,z);this.dummy.quaternion.setFromRotationMatrix(this.puddleBasis)
    this.dummy.scale.set(.42+detailRandom(seed+3)*.43,.72+detailRandom(seed+5)*.9,1);this.dummy.updateMatrix();this.puddles.setMatrixAt(index,this.dummy.matrix)
    this.puddles.setColorAt(index,this.tint.set('#91a9ad').multiplyScalar(.88+detailRandom(seed+7)*.18))
  }

  private placeStagePuddles(){
    if(!this.puddles)return
    const count=this.puddles.count,stageSeed=this.stage.id.split('').reduce((sum,char)=>sum+char.charCodeAt(0),0)
    for(let i=0;i<count;i++){
      const distance=(i+.5)/count*this.stage.length,road=route(this.stage,distance),seed=stageSeed+i*17,lateral=(detailRandom(seed)-.5)*road.width*.48,p=roadPoint(this.stage,distance,lateral)
      this.placePuddle(i,p.x,p.z,road.tx,road.tz,seed)
    }
    this.puddles.instanceMatrix.needsUpdate=true;if(this.puddles.instanceColor)this.puddles.instanceColor.needsUpdate=true;this.puddles.computeBoundingSphere()
  }

  private placeOpenWorldPuddles(x:number,z:number){
    if(!this.puddles)return
    this.puddleCenter.set(x,z);const count=this.puddles.count,tileX=Math.floor(x/80),tileZ=Math.floor(z/80)
    for(let i=0;i<count;i++){
      const seed=tileX*1739+tileZ*7919+i*31,candidateX=x+(detailRandom(seed)-.5)*150,candidateZ=z+(detailRandom(seed+1)-.5)*150,road=nearestRoad(candidateX,candidateZ)
      if(road.separation>road.width*.48){this.dummy.position.set(0,-10000,0);this.dummy.quaternion.identity();this.dummy.scale.setScalar(0);this.dummy.updateMatrix();this.puddles.setMatrixAt(i,this.dummy.matrix);continue}
      const lateral=(detailRandom(seed+2)-.5)*road.width*.42
      this.placePuddle(i,road.x+road.nx*lateral,road.z+road.nz*lateral,road.tx,road.tz,seed)
    }
    this.puddles.instanceMatrix.needsUpdate=true;if(this.puddles.instanceColor)this.puddles.instanceColor.needsUpdate=true;this.puddles.computeBoundingSphere()
  }
}
