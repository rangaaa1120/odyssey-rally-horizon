import * as THREE from 'three'
import type {Stage} from './stages'
import type {Obstacle} from './physics'
import {WORLD_ROADS,WORLD_LOCATIONS,REGIONS,regionAt,worldHeight,worldRandom,nearestRoad,type WorldRoad} from './open-world-data'
import {worldSurfaces} from './surface-materials'
import {treeCrown,treeTrunk,naturalRock,grassTuft,shrubCluster} from './natural-assets'
import {disposeObject} from './car-model'
import {roadsideLibrary,type RoadsideAsset,type AssetCollider} from './roadside-assets'

const TILE=160
type RoadFrame={x:number;z:number}
const roadFrameCache=new WeakMap<WorldRoad,RoadFrame[]>()
function roadFrames(road:WorldRoad){
 let frames=roadFrameCache.get(road);if(frames)return frames
 const points=road.points;frames=new Array(points.length)
 for(let i=0;i<points.length;i++){
  const p=points[i],before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)]
  let ax=p.x-before.x,az=p.z-before.z,bx=after.x-p.x,bz=after.z-p.z
  let al=Math.hypot(ax,az),bl=Math.hypot(bx,bz)
  if(al<1e-5){ax=bx;az=bz;al=bl}if(bl<1e-5){bx=ax;bz=az;bl=al}
  if(al<1e-5||bl<1e-5){frames[i]={x:1,z:0};continue}
  ax/=al;az/=al;bx/=bl;bz/=bl
  const n1x=-az,n1z=ax,n2x=-bz,n2z=bx
  let mx=n1x+n2x,mz=n1z+n2z,ml=Math.hypot(mx,mz)
  if(ml<1e-5){mx=n2x;mz=n2z;ml=1}
  mx/=ml;mz/=ml
  const scale=Math.min(1.5,1/Math.max(.67,mx*n2x+mz*n2z))
  frames[i]={x:mx*scale,z:mz*scale}
 }
 roadFrameCache.set(road,frames);return frames
}
type Tile={x:number;z:number;group:THREE.Group;obstacles:Obstacle[];crowns:THREE.InstancedMesh[];details:THREE.Group;lastNear:boolean}
/** Small bounded tile cache. Collision and rendering share deterministic placements. */
export class OpenWorld {
 readonly group=new THREE.Group()
 private tiles=new Map<string,Tile>()
 private queryCache=new Map<string,Obstacle[]>()
 private pending:{x:number;z:number;distance:number}[]=[]
 private centre=''
 private wind={value:0}
 private shared=new Set<THREE.BufferGeometry>()
 private surfaces:ReturnType<typeof worldSurfaces>
 private terrainMaterials:THREE.Material[]
 private rockMaterial:THREE.MeshStandardMaterial
 private trunkMaterial:THREE.MeshStandardMaterial
 private leafMaterial:THREE.MeshStandardMaterial
 private signMaterial=new THREE.MeshStandardMaterial({color:'#d5c49b',roughness:.85})
 private accentMaterial=new THREE.MeshStandardMaterial({color:'#c38953',roughness:.8,emissive:'#9a592d',emissiveIntensity:.25})
 private geo:{pine:THREE.BufferGeometry;broad:THREE.BufferGeometry;cactus:THREE.BufferGeometry;pineLow:THREE.BufferGeometry;broadLow:THREE.BufferGeometry;trunk:THREE.BufferGeometry;rock:THREE.BufferGeometry;grass:THREE.BufferGeometry;post:THREE.BufferGeometry;board:THREE.BufferGeometry}
 private shrub=shrubCluster()
 private roadside:ReturnType<typeof roadsideLibrary>
 private dummy=new THREE.Object3D()
 private color=new THREE.Color()
 private disposed=false
  private regionColors=REGIONS.map(r=>new THREE.Color(r.color))
  private tintGround(x:number,z:number){let red=0,green=0,blue=0,total=0;for(let i=0;i<REGIONS.length;i++){const r=REGIONS[i],weight=1/(1+(((x-r.x)**2+(z-r.z)**2)/160000)**3),c=this.regionColors[i];red+=c.r*weight;green+=c.g*weight;blue+=c.b*weight;total+=weight}return this.color.setRGB(red/total,green/total,blue/total)}
 constructor(private stage:Stage,private high:boolean,quality:'low'|'medium'|'high'=high?'high':'medium'){
  this.surfaces=worldSurfaces(!!stage.rain,quality)
  this.roadside=roadsideLibrary(this.surfaces)
  for(const kind of ['fallen-pine','log-stack','fence','power-pole','cabin','garage','ruin','beacon','overlook','rally-shelter'] as RoadsideAsset[])this.roadside.template(kind).traverse(o=>{if(o instanceof THREE.Mesh)this.shared.add(o.geometry)})
  this.terrainMaterials=[this.surfaces.material('grass','#ffffff',true),this.surfaces.material('sand','#ffffff',true),this.surfaces.material('rock','#ffffff',true)]
  this.rockMaterial=this.surfaces.material('rock','#ffffff');this.trunkMaterial=this.surfaces.material('bark','#85765d');this.leafMaterial=this.surfaces.material('foliage','#ffffff',true);this.leafMaterial.side=THREE.DoubleSide
  const foliageStyle=this.leafMaterial.onBeforeCompile
  this.leafMaterial.onBeforeCompile=(shader,renderer)=>{foliageStyle.call(this.leafMaterial,shader,renderer);shader.uniforms.windTime=this.wind;shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x+=sin(windTime+position.y+instanceMatrix[3].x*.11)*max(position.y,0.)*.008;\n#endif\n')}
  this.geo={pine:treeCrown('pine',high),broad:treeCrown('broadleaf',high),cactus:treeCrown('cactus',false),pineLow:treeCrown('pine',false),broadLow:treeCrown('broadleaf',false),trunk:treeTrunk(),rock:naturalRock(1),grass:grassTuft(),post:new THREE.BoxGeometry(.16,2.3,.16),board:new THREE.BoxGeometry(2.5,.7,.16)}
  for(const geometry of Object.values(this.geo))this.shared.add(geometry)
  this.shared.add(this.shrub)
  const water=new THREE.Mesh(new THREE.PlaneGeometry(6000,1800,24,12),new THREE.MeshStandardMaterial({color:'#40999e',roughness:.42,metalness:0,envMapIntensity:.45}));water.rotation.x=-Math.PI/2;water.position.set(0,-3,2600);this.group.add(water)
  // Low-cost far terrain only; detailed terrain/vegetation is streamed, never built globally.
  const horizon=new THREE.PlaneGeometry(4800,4800,80,80);horizon.rotateX(-Math.PI/2);const p=horizon.attributes.position,c=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,worldHeight(x,z)-3);this.tintGround(x,z).toArray(c,i*3)}horizon.setAttribute('color',new THREE.BufferAttribute(c,3));horizon.computeVertexNormals();const far=new THREE.Mesh(horizon,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));this.group.add(far)
 }
 private key(x:number,z:number){return x+','+z}
 /** Guaranteed collision neighbourhood before simulation or safe resume. */
 warmup(x:number,z:number){const tx=Math.floor(x/TILE),tz=Math.floor(z/TILE);for(let i=tx-1;i<=tx+1;i++)for(let j=tz-1;j<=tz+1;j++)this.load(i,j);this.plan(tx,tz)}
 private plan(x:number,z:number){
  const key=this.key(x,z);if(key===this.centre)return;this.centre=key;this.pending=[]
  for(let i=x-3;i<=x+3;i++)for(let j=z-3;j<=z+3;j++)if(!this.tiles.has(this.key(i,j)))this.pending.push({x:i,z:j,distance:(i-x)**2+(j-z)**2})
  this.pending.sort((a,b)=>a.distance-b.distance)
  for(const [key,tile] of this.tiles)if(Math.abs(tile.x-x)>3||Math.abs(tile.z-z)>3){this.release(tile);this.tiles.delete(key)}
  this.queryCache.clear()
 }
 private release(tile:Tile){
  tile.group.traverse(o=>{if(o instanceof THREE.Mesh){if(!this.shared.has(o.geometry))o.geometry.dispose();if(o instanceof THREE.InstancedMesh)o.dispose()}})
  this.group.remove(tile.group)
 }
 private load(tx:number,tz:number){
  const key=this.key(tx,tz);if(this.tiles.has(key))return
  const x=tx*TILE,z=tz*TILE,cx=x+TILE/2,cz=z+TILE/2,region=regionAt(cx,cz),group=new THREE.Group(),details=new THREE.Group(),obstacles:Obstacle[]=[],crowns:THREE.InstancedMesh[]=[]
  const tile:Tile={x:tx,z:tz,group,details,obstacles,crowns,lastNear:true};group.userData.tile={x,z};details.userData.tile={x,z};group.add(details);this.tiles.set(key,tile);this.group.add(group);this.queryCache.clear()
  const g=new THREE.PlaneGeometry(TILE,TILE,this.high?24:16,this.high?24:16);g.rotateX(-Math.PI/2);const p=g.attributes.position,colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){const wx=p.getX(i)+cx,wz=p.getZ(i)+cz;p.setXYZ(i,wx,worldHeight(wx,wz)-.08,wz);g.attributes.uv.setXY(i,wx*.22,wz*.22);this.tintGround(wx,wz).multiplyScalar(.94+.065*Math.sin(wx*.025+wz*.018)+.025*Math.cos(wx*.063-wz*.031)+.02*Math.sin(wx*.009-wz*.012)).toArray(colors,i*3)}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.computeVertexNormals();const terrain=new THREE.Mesh(g,this.terrainMaterials[region.id==='desert'?1:region.id==='canyon'?2:0]);terrain.receiveShadow=true;group.add(terrain)
  this.roads(group,tx,tz)
  const dry=region.id==='desert'||region.id==='canyon',woodland=region.id==='forest',count=woodland?(this.high?100:60):dry?12:this.high?48:30
  const placements:{x:number;y:number;z:number;scale:number;angle:number;species:number}[]=[]
  const blocked=(wx:number,wz:number,radius:number)=>{const r=nearestRoad(wx,wz);return r.separation<r.width/2+radius+3||WORLD_LOCATIONS.some(l=>Math.hypot(wx-l.x,wz-l.z)<22)||worldHeight(wx,wz)<0}
  for(let i=0;i<count;i++){
   const seed=tx*1739+tz*7919+i*31,wx=x+worldRandom(seed)*TILE,wz=z+worldRandom(seed+1)*TILE,cluster=.5+.5*Math.sin(wx*.025)*Math.cos(wz*.018)
   if(worldRandom(seed+9)>cluster*.65+.3||blocked(wx,wz,2.5))continue
   const scale=.65+worldRandom(seed+3)*.65,y=worldHeight(wx,wz);placements.push({x:wx,y,z:wz,scale,angle:worldRandom(seed+5)*6.28,species:dry?2:worldRandom(seed+4)>.5?1:0});obstacles.push({x:wx,z:wz,y,radius:.3*scale,height:6.3*scale})
  }
  for(const species of [0,1,2]){
   const entries=placements.filter(p=>p.species===species);if(!entries.length)continue
   const mesh=new THREE.InstancedMesh(species===2?this.geo.cactus:species===1?this.geo.broad:this.geo.pine,this.leafMaterial,entries.length),trunks=species===2?null:new THREE.InstancedMesh(this.geo.trunk,this.trunkMaterial,entries.length)
   mesh.userData.species=species
   entries.forEach((p,i)=>{this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.angle,0);this.dummy.scale.setScalar(p.scale);this.dummy.updateMatrix();mesh.setMatrixAt(i,this.dummy.matrix);trunks?.setMatrixAt(i,this.dummy.matrix);mesh.setColorAt(i,this.color.set(species===2?'#7c8866':species===1?'#567351':'#3c5e4d').multiplyScalar(.85+worldRandom(i+tx)*.3))});mesh.computeBoundingSphere();mesh.castShadow=true;group.add(mesh);if(trunks){trunks.computeBoundingSphere();trunks.castShadow=true;group.add(trunks)}crowns.push(mesh)
  }
  const rocks:{x:number;z:number;scale:number}[]=[]
  for(let i=0;i<(region.id==='canyon'?16:8);i++){const seed=tx*1237+tz*3511+i*53,wx=x+worldRandom(seed)*TILE,wz=z+worldRandom(seed+6)*TILE,scale=(region.id==='canyon'?2:1)+worldRandom(seed+5)*(region.id==='canyon'?5:2);if(!blocked(wx,wz,scale+1))rocks.push({x:wx,z:wz,scale})}
  if(rocks.length){const mesh=new THREE.InstancedMesh(this.geo.rock,this.rockMaterial,rocks.length);rocks.forEach((p,i)=>{const y=worldHeight(p.x,p.z);this.dummy.position.set(p.x,y+p.scale*.25,p.z);this.dummy.rotation.set(.1,worldRandom(i+tx)*6,.05);this.dummy.scale.set(p.scale,p.scale*(region.id==='canyon'?1.6:.8),p.scale);this.dummy.updateMatrix();mesh.setMatrixAt(i,this.dummy.matrix);mesh.setColorAt(i,this.color.set(region.id==='canyon'?'#b08970':'#929488'));obstacles.push({x:p.x,z:p.z,y,radius:p.scale*.85,height:p.scale*(region.id==='canyon'?1.8:1)})});mesh.computeBoundingSphere();mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)}
  if(!dry){const clumps:{x:number;z:number}[]=[];for(let i=0;i<(this.high?90:36);i++){const seed=tx*397+tz*719+i*11,wx=x+worldRandom(seed)*TILE,wz=z+worldRandom(seed+6)*TILE,r=nearestRoad(wx,wz);if(r.separation>r.width/2+1&&r.separation<45&&worldHeight(wx,wz)>0)clumps.push({x:wx,z:wz})}if(clumps.length){const mesh=new THREE.InstancedMesh(this.geo.grass,this.leafMaterial,clumps.length);clumps.forEach((p,i)=>{this.dummy.position.set(p.x,worldHeight(p.x,p.z),p.z);this.dummy.rotation.set(0,i*2.4,0);this.dummy.scale.setScalar(.8+worldRandom(i)*.8);this.dummy.updateMatrix();mesh.setMatrixAt(i,this.dummy.matrix);mesh.setColorAt(i,this.color.set('#8b9772'))});mesh.computeBoundingSphere();details.add(mesh)}}
  for(const location of WORLD_LOCATIONS){if(Math.floor(location.x/TILE)!==tx||Math.floor(location.z/TILE)!==tz)continue
   const marker=new THREE.Group(),r=nearestRoad(location.x,location.z);marker.position.set(location.x,worldHeight(location.x,location.z),location.z);marker.rotation.y=r.heading
   const add=(geo:THREE.BufferGeometry,mat:THREE.Material,px:number,py:number,pz:number)=>{const m=new THREE.Mesh(geo,mat);m.position.set(px,py,pz);m.castShadow=true;marker.add(m);return m}
   add(this.geo.post,this.trunkMaterial,-1.1,1.15,0);add(this.geo.post,this.trunkMaterial,1.1,1.15,0);add(this.geo.board,location.kind==='event'||location.kind==='trial'?this.accentMaterial:this.signMaterial,0,1.75,0)
   const kind:RoadsideAsset=location.kind==='service'?'garage':location.id==='coast-view'?'beacon':location.kind==='viewpoint'||location.id==='harbour'?'overlook':location.kind==='ruin'?'ruin':location.id==='timber-yard'?'log-stack':location.id==='watch-cabin'||location.id==='vineyard'?'cabin':'rally-shelter'
   const landmark=this.placeRoadside(kind,location.x,location.z,group,obstacles,Math.sign(r.lateral)||1);if(landmark)landmark.userData.location=location.id
   if(location.id==='home-service'||location.id==='vineyard')for(let i=0;i<3;i++)this.placeRoadside('cabin',r.x+r.tx*(35+i*30),r.z+r.tz*(35+i*30),group,obstacles,i%2?1:-1)
   // Signs and plaques are deliberately non-solid, so their generous discovery area is safe.
   group.add(marker)
  }
  // Sparse, purposeful roadside clusters. Not extra random objects on the driving line.
  const nearest=nearestRoad(cx,cz),seed=tx*173+tz*719
  const shrubs=new THREE.InstancedMesh(this.shrub,this.leafMaterial,this.high?18:9)
  for(let i=0;i<shrubs.count;i++){const wx=x+worldRandom(seed+i*23)*TILE,wz=z+worldRandom(seed+i*23+1)*TILE,r=nearestRoad(wx,wz),scale=r.separation<r.width/2+1.5||worldHeight(wx,wz)<0?0:.7+worldRandom(seed+i*23+2)*.7;this.dummy.position.set(wx,worldHeight(wx,wz),wz);this.dummy.rotation.set(0,i*2.4,0);this.dummy.scale.setScalar(scale);this.dummy.updateMatrix();shrubs.setMatrixAt(i,this.dummy.matrix);shrubs.setColorAt(i,this.color.set(dry?'#999672':'#69805a'))}
  shrubs.computeBoundingSphere();details.add(shrubs)
  if(nearest.separation<100){
   if(woodland){this.placeRoadside('fallen-pine',cx,cz,details,obstacles,1);if(worldRandom(seed)>.55)this.placeRoadside('log-stack',cx+18,cz-20,group,obstacles,-1)}
   if(region.id==='home'){this.placeRoadside('fence',cx,cz,details,obstacles,1);this.placeRoadside('fence',cx+nearest.tx*7,cz+nearest.tz*7,details,obstacles,1)}
   if(nearest.road.surface==='tarmac'&&worldRandom(seed)>.3)this.placeRoadside('power-pole',cx,cz,group,obstacles,-1)
  }
 }
 private placeRoadside(kind:RoadsideAsset,x:number,z:number,group:THREE.Group,obstacles:Obstacle[],side:number){
  const r=nearestRoad(x,z),template=this.roadside.template(kind),local=template.userData.colliders as AssetCollider[],heading=r.heading,cos=Math.cos(heading),sin=Math.sin(heading)
  for(const setback of [20,28,38,48,60])for(const turn of [0,.65,-.65,1.3,-1.3,Math.PI]){
   const nx=r.nx*Math.cos(turn)-r.nz*Math.sin(turn),nz=r.nx*Math.sin(turn)+r.nz*Math.cos(turn),px=r.x+nx*side*setback,pz=r.z+nz*side*setback,y=worldHeight(px,pz),owner=group.userData.tile
   if(owner&&(px<owner.x-32||px>owner.x+TILE+32||pz<owner.z-32||pz>owner.z+TILE+32))continue
   if(y<0)continue
   const solids=local.map(c=>({x:px+cos*c.x+sin*c.z,z:pz-sin*c.x+cos*c.z,y:y-1,radius:c.radius,height:c.height+2}))
   if(solids.some(c=>{const road=nearestRoad(c.x,c.z);return road.separation<road.width/2+c.radius+2||obstacles.some(o=>Math.hypot(o.x-c.x,o.z-c.z)<o.radius+c.radius+.5)}))continue
   const prop=template.clone(true);prop.position.set(px,y,pz);prop.rotation.y=heading
   if(['garage','cabin','beacon','ruin','overlook'].includes(kind)){
    const extent=kind==='garage'?8:kind==='cabin'?4.2:4
    let top=y,bottom=y;for(const dx of [-extent,extent])for(const dz of [-extent,extent]){const h=worldHeight(px+dx,pz+dz);top=Math.max(top,h);bottom=Math.min(bottom,h)}
    prop.position.y=top;const height=top-bottom+.3,pad=new THREE.Mesh(new THREE.BoxGeometry(extent*2,height,extent*2),this.roadside.materials[2]);pad.position.set(px,bottom+height/2-.25,pz);pad.receiveShadow=true;group.add(pad)
    for(const c of solids)c.height+=top-y
   }
   group.add(prop);obstacles.push(...solids);return prop
  }
 }
 private roads(group:THREE.Group,tx:number,tz:number){
  const pavement = new THREE.Color()
  const position:number[]=[],uv:number[]=[],color:number[]=[],indices=Array.from({length:5},()=>[] as number[])
  for(const road of WORLD_ROADS)for(let i=1;i<road.points.length;i++){
   const a=road.points[i-1],b=road.points[i];if(Math.floor((a.x+b.x)/2/TILE)!==tx||Math.floor((a.z+b.z)/2/TILE)!==tz)continue
   const frames=roadFrames(road),base=position.length/3,lanes=[-1.25,-1,-.24,0,.24,1,1.25]
   for(let endpoint=0;endpoint<2;endpoint++){
    const index=i-1+endpoint,p=road.points[index],frame=frames[index]
    for(const lane of lanes){
     const x=p.x+frame.x*lane*road.width/2,z=p.z+frame.z*lane*road.width/2,shoulder=Math.abs(lane)>1
     position.push(x,worldHeight(x,z)+(shoulder?-.025:.045),z);uv.push(x*.075,z*.075)
     const baseColor=shoulder?regionAt(x,z).color:road.surface==='tarmac'?'#6b7470':road.surface==='mud'?'#8d7b61':road.surface==='dirt'?'#b1a083':'#b7b09b'
     const rut=Math.max(0,1-Math.abs(Math.abs(lane)-.24)/.18),rutDepth=road.surface==='tarmac'?.045:road.surface==='mud'?.2:.13
     pavement.set(baseColor).lerp(this.tintGround(x,z),shoulder?1:.12).multiplyScalar((1-rut*rutDepth)*(this.stage.rain&&!shoulder?.85:1));pavement.toArray(color,color.length)
    }
   }
   for(let j=0;j<lanes.length-1;j++){const target=indices[Math.abs((lanes[j]+lanes[j+1])/2)>1?4:this.surfaces.roadIndex(road.surface)],v=base+j;target.push(v,v+1,v+lanes.length,v+1,v+lanes.length+1,v+lanes.length)}
  }
  if(!position.length)return
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));const all:number[]=[];indices.forEach((list,i)=>{if(list.length){g.addGroup(all.length,list.length,i);all.push(...list)}});g.setIndex(all);g.computeVertexNormals();const road=new THREE.Mesh(g,this.surfaces.roads);road.receiveShadow=true;group.add(road)
 }
 query(z:number,x:number){
  const bx=Math.floor(x/40),bz=Math.floor(z/40),key=bx+','+bz,cached=this.queryCache.get(key);if(cached)return cached
  // Roadside assets can extend into a neighbouring owner tile; include that owner.
  const result:Obstacle[]=[];for(let i=Math.floor((x-110)/TILE);i<=Math.floor((x+110)/TILE);i++)for(let j=Math.floor((z-110)/TILE);j<=Math.floor((z+110)/TILE);j++){this.load(i,j);for(const o of this.tiles.get(this.key(i,j))!.obstacles)if(Math.abs(o.x-(bx*40+20))<60&&Math.abs(o.z-(bz*40+20))<60)result.push(o)}
  if(this.queryCache.size>128)this.queryCache.clear();this.queryCache.set(key,result);return result
 }
 update(x:number,_y:number,z:number,dt:number,_checkpoint:number){
  this.wind.value+=dt;this.plan(Math.floor(x/TILE),Math.floor(z/TILE));const next=this.pending.shift();if(next)this.load(next.x,next.z)
  for(const tile of this.tiles.values()){const distance=Math.hypot(tile.x*TILE+TILE/2-x,tile.z*TILE+TILE/2-z),near=this.high&&distance<210;tile.details.visible=distance<180;tile.group.visible=distance<660;if(near!==tile.lastNear){tile.lastNear=near;for(const mesh of tile.crowns){const s=mesh.userData.species;mesh.geometry=s===2?this.geo.cactus:s===1?(near?this.geo.broad:this.geo.broadLow):(near?this.geo.pine:this.geo.pineLow);mesh.castShadow=near}}}
 }
 get loadedTiles(){return this.tiles.size}
 dispose(){if(this.disposed)return;this.disposed=true;for(const tile of this.tiles.values())this.release(tile);this.tiles.clear();this.queryCache.clear();for(const g of this.shared)g.dispose();for(const template of this.roadside.templates.values())disposeObject(template);for(const m of [...this.terrainMaterials,...this.surfaces.roads,this.rockMaterial,this.trunkMaterial,this.leafMaterial,this.signMaterial,this.accentMaterial,...this.roadside.materials]){for(const value of Object.values(m))if(value instanceof THREE.Texture)value.dispose();m.dispose()}disposeObject(this.group)}
}
