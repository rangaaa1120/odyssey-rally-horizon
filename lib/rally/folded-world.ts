import * as THREE from 'three'
import {villageHouse} from './village-house'
import {worldSurfaces} from './surface-materials'
import {treeCrown,treeTrunk,naturalRock,grassTuft,foliageLOD,shrubCluster} from './natural-assets'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { route, roadPoint, locateRoute, surfaceAt, terrainHeight, type Stage } from './stages'
import { RallyEvent, eventClearance } from './event'
import { addPolyforkWorldAsset, type WorldAssetId } from './polyfork-world-assets'
import type { Obstacle } from './physics'
const random=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)}
const colors:Record<string,[string,string,string]>={village:['#96ad7f','#507854','#a9a18d'],forest:['#6b946f','#365d49','#879687'],alpine:['#9cae89','#49745c','#a5ada1'],canyon:['#cf9b7b','#899163','#b98063'],desert:['#d2b48b','#93966a','#bd9475'],coast:['#91b19a','#557e69','#a8b3a5']}
export class FoldedWorld {
  readonly group=new THREE.Group()
  readonly obstacles:Obstacle[]=[]
  readonly gates:THREE.Group[]=[]
  private chunks:{x:number;z:number;group:THREE.Group;details:THREE.Group}[]=[]
  private treeLODs:{x:number;z:number;near:THREE.InstancedMesh;far:THREE.InstancedMesh}[]=[]
  private wind={value:0}
  private bins=new Map<string,Obstacle[]>()
  private queryCache=new Map<string,Obstacle[]>()
  private event:RallyEvent
  constructor(private stage:Stage,high:boolean,quality:'low'|'medium'|'high'=high?'high':'medium'){
    const path=stage.path!,dummy=new THREE.Object3D(),tint=new THREE.Color()
    const sections=stage.campaign!.sections
    const biomeAt=(d:number)=>{let biome=sections[0].biome;for(const s of sections)if(d/stage.length>=s.at)biome=s.biome;return biome}
    const groundColor=(d:number)=>{let i=0;while(i<sections.length-1&&d/stage.length>=sections[i+1].at)i++;const c=new THREE.Color(colors[sections[i].biome]?.[0]??stage.ground);if(i>0){const blend=Math.min(1,(d-sections[i].at*stage.length)/65);c.lerp(new THREE.Color(colors[sections[i-1].biome]?.[0]??stage.ground),1-blend)}return c}
    const surfaces=worldSurfaces(!!stage.rain,quality),terrainMat=surfaces.material('ground','#ffffff',true),roadMat=surfaces.roads
    const trunkMat=surfaces.material('bark','#776752'),leafMat=surfaces.material('foliage','#ffffff',true),rockMat=surfaces.material('rock');leafMat.side=THREE.DoubleSide
    const foliageStyle=leafMat.onBeforeCompile
    leafMat.onBeforeCompile=(shader,renderer)=>{foliageStyle.call(leafMat,shader,renderer);shader.uniforms.windTime=this.wind;shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\ntransformed.x+=sin(windTime*1.2+position.y+instanceMatrix[3].x*.13)*max(position.y,0.)*.009;\n#endif\n')}
    const treeGeo=treeCrown('pine',high),broadGeo=treeCrown('broadleaf',high),cactusGeo=treeCrown('cactus',high),trunkGeo=treeTrunk(),rockGeo=naturalRock(high?2:1),grassGeo=grassTuft()
    const lowPine=treeCrown('pine',false),lowBroad=treeCrown('broadleaf',false),lowCactus=treeCrown('cactus',false)
    const minX=Math.floor((Math.min(...path.map(p=>p.x))-100)/100)*100,maxX=Math.ceil((Math.max(...path.map(p=>p.x))+100)/100)*100,minZ=Math.floor((Math.min(...path.map(p=>p.z))-100)/100)*100,maxZ=Math.ceil((Math.max(...path.map(p=>p.z))+100)/100)*100
    for(let x=minX;x<maxX;x+=100)for(let z=minZ;z<maxZ;z+=100){
      const group=new THREE.Group(),details=new THREE.Group(),centerX=x+50,centerZ=z+50;group.add(details);this.group.add(group);this.chunks.push({x:centerX,z:centerZ,group,details})
      const g=new THREE.PlaneGeometry(100,100,high?20:12,high?20:12);g.rotateX(-Math.PI/2);const pos=g.attributes.position,shade=new Float32Array(pos.count*3)
      for(let i=0;i<pos.count;i++){const wx=pos.getX(i)+centerX,wz=pos.getZ(i)+centerZ,r=locateRoute(stage,wx,wz);pos.setXYZ(i,wx,terrainHeight(stage,wx,wz)-.18,wz);g.attributes.uv.setXY(i,wx*.2,wz*.2);tint.copy(groundColor(r.distance)).multiplyScalar(.94+.065*Math.sin(wx*.027+wz*.013)+.022*Math.cos(wx*.009-wz*.014));tint.toArray(shade,i*3)}
      g.setAttribute('color',new THREE.BufferAttribute(shade,3));g.computeVertexNormals();const ground=new THREE.Mesh(g,terrainMat);ground.receiveShadow=true;group.add(ground)
      const r=locateRoute(stage,centerX,centerZ),biome=biomeAt(r.distance),palette=colors[biome]??colors.alpine,count=high?22:10
      const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,count),trees=new THREE.InstancedMesh(biome==='desert'||biome==='canyon'?cactusGeo:biome==='village'||biome==='coast'||random(x+z)>.55?broadGeo:treeGeo,leafMat,count),rocks=new THREE.InstancedMesh(rockGeo,rockMat,6)
      for(let i=0;i<count;i++){
        const seed=x*13+z*71+i,wx=x+random(seed)*100,wz=z+random(seed+7)*100,near=locateRoute(stage,wx,wz),blocked=near.separation<near.width/2+5||eventClearance(stage,wx,wz),scale=blocked?0:.65+random(seed+9)*.6,y=terrainHeight(stage,wx,wz)
        dummy.position.set(wx,y,wz);dummy.rotation.set(0,random(seed+8)*6,0);dummy.scale.set(scale,scale,scale);dummy.updateMatrix();trees.setMatrixAt(i,dummy.matrix);trees.setColorAt(i,new THREE.Color(palette[1]).multiplyScalar(.85+random(seed+6)*.4))
        dummy.position.y=y;dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix)
        if(scale&&near.separation<28)this.obstacles.push({x:wx,z:wz,y,radius:.4*scale,height:7*scale})
      }
      for(let i=0;i<6;i++){
        const seed=x*19+z*11+i,wx=x+random(seed+2)*100,wz=z+random(seed+5)*100,near=locateRoute(stage,wx,wz),scale=near.separation<near.width/2+5||eventClearance(stage,wx,wz)?0:Math.min(near.separation-near.width/2-2,(biome==='canyon'?5:1)+random(seed+4)*(biome==='alpine'?9:3)),y=terrainHeight(stage,wx,wz)
        dummy.position.set(wx,y+scale*.3,wz);dummy.rotation.set(0,random(seed+1)*6,.1);dummy.scale.set(scale,scale*(biome==='canyon'?2:1),scale);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);rocks.setColorAt(i,new THREE.Color(palette[2]))
        if(scale&&near.separation<40)this.obstacles.push({x:wx,z:wz,y,radius:scale,height:scale*2})
      }
      const grass=new THREE.InstancedMesh(grassGeo,leafMat,high?72:28)
      for(let i=0;i<grass.count;i++){
        const seed=x*31+z*13+i,wx=x+random(seed+11)*100,wz=z+random(seed+15)*100,near=locateRoute(stage,wx,wz),size=near.separation<near.width/2+.65||near.separation>35?0:.35+random(seed+19)*.65
        dummy.position.set(wx,terrainHeight(stage,wx,wz),wz);dummy.rotation.set(0,random(seed)*6.28,0);dummy.scale.set(size,size*(biome==='desert'?.55:1),size);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);tint.set(palette[1]).multiplyScalar(1.6);grass.setColorAt(i,tint)
      }
      grass.computeBoundingSphere();details.add(grass)
      // Reuse deterministic roadside placements without changing tree colliders.
      const shrubs=new THREE.InstancedMesh(shrubCluster(),grass.material,Math.floor(grass.count/4)),shrubMatrix=new THREE.Matrix4(),shrink=new THREE.Matrix4().makeScale(.65,.65,.65)
      for(let i=0;i<shrubs.count;i++){grass.getMatrixAt(i*4,shrubMatrix);shrubs.setMatrixAt(i,shrubMatrix.multiply(shrink));grass.getColorAt(i*4,tint);shrubs.setColorAt(i,tint)}
      shrubs.computeBoundingSphere();details.add(shrubs)
      trunks.visible=biome!=='desert'&&biome!=='canyon'
      this.treeLODs.push({x:centerX,z:centerZ,...foliageLOD(group,trees,trees.geometry===treeGeo?lowPine:trees.geometry===broadGeo?lowBroad:lowCactus)})
      for(const mesh of [trees,trunks,rocks]){mesh.castShadow=high;mesh.computeBoundingSphere();group.add(mesh)}
    }
    // Sparse landmarks are placed by route distance, then attached to the existing chunk LOD.
    const detailAt=(d:number,lateral:number,id:WorldAssetId,scale:number,heading=0)=>{
      const p=roadPoint(stage,d,lateral);if(eventClearance(stage,p.x,p.z))return
      let nearest=this.chunks[0];for(const c of this.chunks)if((c.x-p.x)**2+(c.z-p.z)**2<(nearest.x-p.x)**2+(nearest.z-p.z)**2)nearest=c
      addPolyforkWorldAsset(nearest.details,id,new THREE.Vector3(p.x,terrainHeight(stage,p.x,p.z),p.z),scale,p.heading+heading)
    }
    for(let d=120;d<stage.length-45;d+=260){const biome=biomeAt(d);if(biome==='alpine'||biome==='forest'){const r=route(stage,d),side=Math.floor(d/260)%2?1:-1,variant=Math.floor(d/260)%3,id:WorldAssetId=variant===0?'young-pine-0d7695':variant===1?'tall-pine-tree-ab4108':'maple-tree-65fa12',scale=id==='tall-pine-tree-ab4108'?.9:id==='maple-tree-65fa12'?1.08:1.15+random(d+91)*.35;detailAt(d,side*(r.width/2+3.4),id,scale)}}
    for(let d=185;d<stage.length-45;d+=390){const biome=biomeAt(d);if(biome==='alpine'||biome==='forest'){const r=route(stage,d),side=Math.floor(d/390)%2?1:-1,variant=Math.floor(d/390)%3,id:WorldAssetId=variant===0?'round-bush-cd2ac0':variant===1?'medium-rock-e08405':'fallen-log-1685fb';detailAt(d,side*(r.width/2+4.5),id,variant===2?.9:1,random(d+18)*Math.PI)}else if(biome==='desert'||biome==='canyon'){const r=route(stage,d),side=Math.floor(d/390)%2?1:-1,id:WorldAssetId=Math.floor(d/390)%2?'creosote-bush-5b17d5':'medium-rock-e08405';detailAt(d,side*(r.width/2+4.8),id,id==='creosote-bush-5b17d5'?.62:1,random(d+73)*Math.PI)}else if(biome==='coast'){const r=route(stage,d),side=Math.floor(d/390)%2?1:-1;detailAt(d,side*(r.width/2+4.2),'tamarisk-bush-ba4337',.58,random(d+27)*Math.PI)}}
    for(let d=190;d<stage.length-80;d+=520){const biome=biomeAt(d);if(biome!=='alpine'&&biome!=='village'&&biome!=='desert'&&biome!=='canyon'&&biome!=='coast')continue;const r=route(stage,d),side=Math.floor(d/520)%2?1:-1,variant=Math.floor(d/520)%3,id:WorldAssetId=(biome==='alpine'||biome==='coast')?(biome==='alpine'&&variant===2?'log-cabin-4fac3b':'alpine-chalet-47d59e'):'adobe-colonial-farmhouse-cf13d8';detailAt(d,side*(r.width/2+20),id,(biome==='alpine'||biome==='coast')?.9:.82);for(const offset of [-4,4])detailAt(d+offset,side*(r.width/2+7),'wooden-fence-section-5f04b7',2.1);if(biome==='village')detailAt(d,side*(r.width/2+5.3),'street-sign-post-c621b4',.86,r.heading)}
    for(let i=0;i<stage.gates.length;i+=2){const d=stage.gates[i],r=route(stage,d),side=i%4===0?1:-1;detailAt(d,side*(r.width/2+2.5),'spectator-d086fe',.9);if(biomeAt(d)==='forest'&&i%4===0)detailAt(d,side*(r.width/2+5.8),'trail-signpost-bd29a7',.94,r.heading)}
    for(let start=0;start<stage.length;start+=120){
      const end=Math.min(stage.length,start+120),rows=Math.ceil((end-start)/(high?2:3)),vertices:number[]=[],shade:number[]=[],uv:number[]=[],indices:number[]=[],roadIndices=Array.from({length:5},()=>[] as number[]),lanes=[-2.7,-1.2,-1,-.7,0,.7,1,1.2,2.7]
      for(let i=0;i<=rows;i++){
        const d=start+(end-start)*i/rows,r=route(stage,d),surface=surfaceAt(stage,r.x,r.z)
        for(let j=0;j<lanes.length;j++){
          const lane=lanes[j],p=roadPoint(stage,d,lane*r.width/2),shoulder=Math.abs(lane)>1
          // Stretch the seamless source tile along the road so long straight
          // sections do not show short, repeating texture bands.
          vertices.push(p.x,terrainHeight(stage,p.x,p.z)+(Math.abs(lane)>2?-.16:.04),p.z);uv.push(lane*r.width*.2,d*.075)
          tint.copy(shoulder?groundColor(d):new THREE.Color(surface==='tarmac'?'#555e60':surface==='mud'?'#736049':stage.road));tint.multiplyScalar((Math.abs(lane)===.7?.86:1)*(.94+Math.sin(d*.2)*.035));shade.push(tint.r,tint.g,tint.b)
          if(i<rows&&j<lanes.length-1){const n=i*lanes.length+j;roadIndices[Math.abs((lane+lanes[j+1])/2)>1?4:surfaces.roadIndex(surface)].push(n,n+1,n+lanes.length,n+1,n+lanes.length+1,n+lanes.length)}
        }
      }
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));for(const [id,part] of roadIndices.entries())if(part.length){g.addGroup(indices.length,part.length,id);indices.push(...part)}g.setIndex(indices);g.computeVertexNormals();const road=new THREE.Mesh(g,roadMat);road.receiveShadow=true;this.group.add(road)
    }
    const white=new THREE.MeshStandardMaterial({color:'#e9e1ca',roughness:.8}),red=new THREE.MeshStandardMaterial({color:'#da593c'}),postGeo=new THREE.BoxGeometry(.15,1.1,.15)
    const posts=new THREE.InstancedMesh(postGeo,white,Math.ceil(stage.length/20)*2)
    for(let i=0;i<posts.count;i++){const d=Math.floor(i/2)*20,r=route(stage,d),p=roadPoint(stage,d,(i%2?1:-1)*(r.width/2+.9));dummy.position.set(p.x,terrainHeight(stage,p.x,p.z)+.55,p.z);dummy.rotation.set(0,p.heading,0);dummy.scale.setScalar(1);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix)}posts.computeBoundingSphere();this.group.add(posts)
    for(const [i,d] of [0,...stage.gates].entries()){
      const r=route(stage,d),gate=new THREE.Group(),major=i===0||i===stage.gates.length;gate.position.set(r.x,r.y,r.z);gate.rotation.y=r.heading
      for(const side of [-1,1]){const post=new THREE.Mesh(new THREE.BoxGeometry(.16,major?5.5:1.6,.16),white);post.position.set(side*(r.width/2+.55),major?2.75:.8,0);gate.add(post);if(!major){const flag=new THREE.Mesh(new THREE.BoxGeometry(.55,.5,.05),i%2?red:white);flag.position.set(side*(r.width/2+.8),1.5,0);gate.add(flag)}}
      if(major){const bar=new THREE.Mesh(new THREE.BoxGeometry(r.width+1.2,.6,.2),i===0?white:red);bar.position.y=5.2;gate.add(bar)}
      this.group.add(gate);if(i)this.gates.push(gate)
    }
    // Small road-facing chevrons before sharp bends provide braking guidance.
    const signGeo=new THREE.PlaneGeometry(1.3,1),signMat=new THREE.MeshBasicMaterial({color:'#e6bb65',side:THREE.DoubleSide}),stripeMat=new THREE.MeshBasicMaterial({color:'#293b38'})
    for(let d=75;d<stage.length-50;d+=35){const a=route(stage,d),b=route(stage,d+30),turn=Math.atan2(a.tx*b.tz-a.tz*b.tx,a.tx*b.tx+a.tz*b.tz);if(Math.abs(turn)<.48)continue;const p=roadPoint(stage,d-20,Math.sign(turn)*(a.width/2+2));const sign=new THREE.Group();sign.position.set(p.x,terrainHeight(stage,p.x,p.z)+1.5,p.z);sign.rotation.y=p.heading;sign.add(new THREE.Mesh(signGeo,signMat));for(const direction of [-1,1]){const line=new THREE.Mesh(new THREE.PlaneGeometry(.65,.13),stripeMat);line.position.set(0,direction*.18,.02);line.rotation.z=direction*Math.sign(turn)*.65;sign.add(line)}this.group.add(sign)}
    if(stage.campaign!.order===0||stage.campaign!.order===11){
      const wallMat=surfaces.material('concrete','#c7bca6'),roofMat=surfaces.material('wood','#805848'),darkMat=new THREE.MeshStandardMaterial({color:'#354c4e'})
      for(let i=0;i<6;i++){
        const d=i*35+15,r=route(stage,d),p=roadPoint(stage,d,(i%2?1:-1)*(r.width/2+18)),y=terrainHeight(stage,p.x,p.z)
        if(i%2){const house=villageHouse(wallMat,roofMat,darkMat,i);house.position.set(p.x,y,p.z);house.rotation.y=r.heading;this.group.add(house)}
        else{const parent=this.chunks.reduce((best,c)=>(c.x-p.x)**2+(c.z-p.z)**2<(best.x-p.x)**2+(best.z-p.z)**2?c:best,this.chunks[0]);addPolyforkWorldAsset(parent.details,i%4===0?'alpine-chalet-47d59e':i%4===2?'log-cabin-4fac3b':'adobe-colonial-farmhouse-cf13d8',new THREE.Vector3(p.x,y,p.z),.9,r.heading)}
        this.obstacles.push({x:p.x,z:p.z,y,radius:5,height:6})
      }
    }
    if(sections.some(s=>s.biome==='coast')){
      const water=new THREE.MeshStandardMaterial({color:'#416b74',roughness:.24,metalness:.05,envMapIntensity:.85})
      water.onBeforeCompile=shader=>{shader.uniforms.waterTime=this.wind;shader.vertexShader='uniform float waterTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal.x-=cos(position.x*.06+waterTime*.5)*.016;objectNormal.y+=sin(position.y*.08+waterTime*.4)*.014;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.z+=sin(position.x*.06+waterTime*.5)*.26+cos(position.y*.08+waterTime*.4)*.18;')}
      const sea=new THREE.Mesh(new THREE.PlaneGeometry(1800,2500,48,64),water);sea.rotation.x=-Math.PI/2;sea.position.set(stage.campaign!.order===11?minX-850:maxX+850,-10,(minZ+maxZ)/2);this.group.add(sea)
    }
    this.event=new RallyEvent(stage,high);this.group.add(this.event.group)
    for(const o of this.obstacles){const key=Math.floor(o.x/40)+','+Math.floor(o.z/40);if(!this.bins.has(key))this.bins.set(key,[]);this.bins.get(key)!.push(o)}
  }
  query(x:number,z:number){
    const bx=Math.floor(x/40),bz=Math.floor(z/40),key=bx+','+bz,cached=this.queryCache.get(key);if(cached)return cached
    const nearby:Obstacle[]=[];for(let a=bx-1;a<=bx+1;a++)for(let b=bz-1;b<=bz+1;b++)nearby.push(...(this.bins.get(a+','+b)??[]))
    if(this.queryCache.size>=256)this.queryCache.clear()
    this.queryCache.set(key,nearby);return nearby
  }
  update(x:number,z:number,dt:number,checkpoint:number){this.wind.value+=dt;for(const c of this.chunks){const d=(c.x-x)**2+(c.z-z)**2;c.group.visible=d<470**2;c.details.visible=d<140**2;}for(const t of this.treeLODs){const near=(t.x-x)**2+(t.z-z)**2<155**2;t.near.visible=near;t.far.visible=!near}for(const [i,gate] of this.gates.entries()){gate.visible=(gate.position.x-x)**2+(gate.position.z-z)**2<390**2;gate.scale.y=i<checkpoint?.85:1}this.event.update(-locateRoute(this.stage,x,z).distance,dt)}
}
