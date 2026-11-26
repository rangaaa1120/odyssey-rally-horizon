import * as THREE from 'three'
import {worldSurfaces} from './surface-materials'
import {treeCrown,treeTrunk,naturalRock,grassTuft,foliageLOD,shrubCluster} from './natural-assets'
import { FoldedWorld } from './folded-world'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { route, terrainHeight, surfaceAt, type Stage } from './stages'
import type { Obstacle } from './physics'
import { RallyEvent, eventClearance } from './event'
import { addPolyforkWorldAsset, type WorldAssetId } from './polyfork-world-assets'
const random=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)}
export class RallyWorld {
  readonly group=new THREE.Group()
  readonly obstacles:Obstacle[]=[]
  readonly gates:THREE.Group[]=[]
  private chunks:{center:number;group:THREE.Group;details:THREE.Group}[]=[]
  private bins=new Map<number,Obstacle[]>()
  private queryCache=new Map<number,Obstacle[]>()
  private materials=new Map<string,THREE.MeshStandardMaterial>()
  private treeLODs:{center:number;near:THREE.InstancedMesh;far:THREE.InstancedMesh}[]=[]
  private wind={value:0}
  private event:RallyEvent|null=null
  private folded:FoldedWorld|null=null
  constructor(readonly stage:Stage,high:boolean,quality:'low'|'medium'|'high'=high?'high':'medium'){
    if(stage.path){this.folded=new FoldedWorld(stage,high,quality);this.group.add(this.folded.group);this.obstacles.push(...this.folded.obstacles);this.gates.push(...this.folded.gates);return}
    const surfaces=worldSurfaces(!!stage.rain,quality)
    const mat=(color:string)=>{if(!this.materials.has(color))this.materials.set(color,new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide}));return this.materials.get(color)!}
    const dummy=new THREE.Object3D()
    const roadMat=surfaces.roads,groundMat=surfaces.material('ground','#ffffff',true),rockMat=surfaces.material('rock',stage.rock),scatterMat=surfaces.material('rock'),trunkMat=surfaces.material('bark','#776752')
    const tint=new THREE.Color(),base=new THREE.Color(stage.ground),tintRock=new THREE.Color(stage.rock)
    const foliageMat=surfaces.material('foliage',stage.foliage,true);foliageMat.side=THREE.DoubleSide
    const foliageStyle=foliageMat.onBeforeCompile
    foliageMat.onBeforeCompile=(shader,renderer)=>{foliageStyle.call(foliageMat,shader,renderer);shader.uniforms.windTime=this.wind;shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\n#ifdef USE_INSTANCING\ntransformed.x+=sin(windTime*1.3+position.y+instanceMatrix[3].x*.12)*max(position.y,0.)*.012;\n#endif\n')}
    const treeGeo=treeCrown(stage.biome==='desert'?'cactus':stage.biome==='jungle'?'broadleaf':'pine',high)
    const lowTree=treeCrown(stage.biome==='desert'?'cactus':stage.biome==='jungle'?'broadleaf':'pine',false),lowBroad=treeCrown('broadleaf',false)
    const broadGeo=treeCrown('broadleaf',high),trunkGeo=treeTrunk(),rockGeo=naturalRock(1),ridgeGeo=naturalRock(high?1:0),shrubGeo=shrubCluster(),postGeo=new THREE.BoxGeometry(.13,.9,.13),grassGeo=grassTuft()
    for(let start=-60;start<stage.length+100;start+=100){
      const chunk=new THREE.Group(),details=new THREE.Group();chunk.add(details);this.group.add(chunk);this.chunks.push({center:start+50,group:chunk,details})
      const terrain=new THREE.PlaneGeometry(500,100,48,high?32:24);terrain.rotateX(-Math.PI/2)
      const pos=terrain.attributes.position
      const groundColors=new Float32Array(pos.count*3)
      for(let i=0;i<pos.count;i++){
        const z=pos.getZ(i)-(start+50),r=route(stage,-z),u=pos.getX(i)/250,a=Math.abs(u)
        // Spend the existing vertex budget on the visible roadside, not distant flat ground.
        const x=r.x+Math.sign(u)*(a<.5?a*60:30+(a-.5)*440)
        pos.setXYZ(i,x,terrainHeight(stage,x,z)-.09,z);terrain.attributes.uv.setXY(i,x*.35,z*.35)
        tint.copy(base).lerp(tintRock,Math.min(.32,Math.max(0,Math.abs(x-r.x)-r.width)*.0018)*(1+.45*Math.sin(z*.017))).multiplyScalar(.94+.065*Math.sin(x*.027+z*.013)+.025*Math.cos(x*.063-z*.031)+.02*Math.sin(x*.009-z*.012));tint.toArray(groundColors,i*3)
      }
      terrain.setAttribute('color',new THREE.BufferAttribute(groundColors,3))
      terrain.computeVertexNormals();const ground=new THREE.Mesh(terrain,groundMat);ground.receiveShadow=true;chunk.add(ground)
      const vertices:number[]=[],indices:number[]=[],colors:number[]=[],uv:number[]=[],roadIndices=Array.from({length:5},()=>[] as number[])
      // Subdivided road and feathered shoulders follow the same height function as physics.
      const lanes=[-1.15,-1,-.82,-.24,0,.24,.82,1,1.15]
      for(let i=0;i<=50;i++){
        const d=start+i*2,r=route(stage,d),surface=surfaceAt(stage,r.x,-d),mud=surface==='mud'
        for(let j=0;j<lanes.length;j++){
          const lane=lanes[j],edge=Math.abs(lane)>1?Math.sin(d*.27)*.23+Math.sin(d*.073)*.4:0,x=r.x+lane*r.width/2+Math.sign(lane)*edge
          vertices.push(x,terrainHeight(stage,x,-d)+.015,-d)
          uv.push(x*.35,-d*.35)
          tint.set(Math.abs(lane)>1?stage.ground:mud?'#6f5c46':surface==='tarmac'?'#555e60':stage.road)
          const track=Math.abs(lane)===.24?(surface==='mud'?.82:surface==='gravel'?.88:surface==='dirt'?.86:.96):Math.abs(lane)===.82?.96:1
          const patch=.96+Math.sin(d*.11+lane*3)*Math.sin(d*.037)*.055
          tint.multiplyScalar(track*patch*(.93+random(d*7+j)*.1)*(stage.rain?.82:1));colors.push(tint.r,tint.g,tint.b)
          if(i<50&&j<lanes.length-1){const n=i*lanes.length+j;roadIndices[Math.abs((lane+lanes[j+1])/2)>1?4:surfaces.roadIndex(surface)].push(n,n+1,n+lanes.length,n+1,n+lanes.length+1,n+lanes.length)}
        }
      }
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));for(const [id,part] of roadIndices.entries())if(part.length){geo.addGroup(indices.length,part.length,id);indices.push(...part)}geo.setIndex(indices);geo.computeVertexNormals()
      const road=new THREE.Mesh(geo,roadMat);road.receiveShadow=true;chunk.add(road)
      const count=high?65:32,trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,count),leaves=new THREE.InstancedMesh(stage.biome!=='desert'&&stage.biome!=='alpine'&&Math.floor((start+60)/100)%3===1?broadGeo:treeGeo,foliageMat,count)
      const rocks=new THREE.InstancedMesh(rockGeo,rockMat,8),posts=new THREE.InstancedMesh(postGeo,mat('#e6dfc9'),10)
      for(let i=0;i<count;i++){
        const seed=i+(start+100)*7,d=start+random(seed+1)*100,r=route(stage,d)
        let x=r.x+(i%2?1:-1)*(r.width/2+7+random(seed+1000)*100)
        if(eventClearance(stage,x,-d))x=r.x+Math.sign(x-r.x)*(r.width/2+40+random(seed)*35)
        const scale=.65+random(seed+2000)*1.2,y=terrainHeight(stage,x,-d)
        dummy.scale.set(scale,scale*(.8+random(seed+28)*.5),scale);dummy.rotation.set(0,random(seed+300)*6.28,0);dummy.position.set(x,y,-d);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix)
        dummy.position.y=y;dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix)
        tint.set('#ffffff').multiplyScalar(.75+random(seed+55)*.5);leaves.setColorAt(i,tint)
        if(Math.abs(x-r.x)<35)this.obstacles.push({x,z:-d,y,radius:.45*scale,height:8*scale})
      }
      for(let i=0;i<8;i++){
        const seed=i+(start+100)*5,d=start+random(seed+90)*100,r=route(stage,d)
        let x=r.x+(i%2?1:-1)*(r.width/2+3+random(seed+70)*24)
        if(eventClearance(stage,x,-d))x=r.x+Math.sign(x-r.x)*(r.width/2+38)
        const y=terrainHeight(stage,x,-d),size=.65+random(seed+35)*1.7
        dummy.position.set(x,y+size*.5,-d);dummy.scale.set(size,size*.8,size);dummy.rotation.set(0,random(seed)*5,0);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix)
        tint.set('#ffffff').multiplyScalar(.75+random(seed+4)*.45);rocks.setColorAt(i,tint)
        this.obstacles.push({x,z:-d,y,radius:size,height:size*1.5})
      }
      for(let i=0;i<10;i++){const d=start+Math.floor(i/2)*20,r=route(stage,d),x=r.x+(i%2?1:-1)*(r.width/2+.7);dummy.position.set(x,terrainHeight(stage,x,-d)+.45,-d);dummy.scale.setScalar(1);dummy.rotation.set(0,0,0);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix)}
      trunks.visible=stage.biome!=='desert';trunks.castShadow=high;rocks.castShadow=high;leaves.castShadow=high
      for(const instanced of [trunks,leaves,rocks,posts]){instanced.computeBoundingSphere();chunk.add(instanced)}
      this.treeLODs.push({center:start+50,...foliageLOD(chunk,leaves,leaves.geometry===broadGeo?lowBroad:lowTree)})
      // Small stones and undergrowth are drawn in batches and culled sooner than the skyline.
      const scatter=new THREE.InstancedMesh(rockGeo,scatterMat,high?32:16)
      for(let i=0;i<scatter.count;i++){
        const seed=start*31+i,d=start+random(seed)*100,r=route(stage,d),side=i%2?1:-1,x=r.x+side*(r.width/2+1.8+random(seed+10)*23),size=.15+random(seed+34)*.7
        dummy.position.set(x,terrainHeight(stage,x,-d)+size*.3,-d);dummy.rotation.set(0,random(seed+3)*6,random(seed+4)*.3);dummy.scale.set(size,size*.6,size);dummy.updateMatrix();scatter.setMatrixAt(i,dummy.matrix);tint.set(stage.rock).multiplyScalar(.8+random(seed+6)*.4);scatter.setColorAt(i,tint)
      }
      scatter.computeBoundingSphere();details.add(scatter)
      const grass=new THREE.InstancedMesh(grassGeo,foliageMat,high?48:20)
      for(let i=0;i<grass.count;i++){
        const seed=start*19+i,d=start+random(seed+2)*100,r=route(stage,d),x=r.x+(i%2?1:-1)*(r.width/2+1.3+Math.pow(random(seed+4),2)*18),size=.45+random(seed+7)*1.3
        dummy.position.set(x,terrainHeight(stage,x,-d),-d);dummy.rotation.set(0,random(seed+5)*6.28,0);dummy.scale.set(size,size*(stage.biome==='desert'?.45:1),size);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix)
        tint.set('#ffffff').multiplyScalar(.85+random(seed+9)*.65);grass.setColorAt(i,tint)
      }
      grass.computeBoundingSphere();details.add(grass)
      // Reuse deterministic roadside placements without changing tree colliders.
      const shrubs=new THREE.InstancedMesh(shrubGeo,grass.material,Math.floor(grass.count/4)),shrubMatrix=new THREE.Matrix4(),shrink=new THREE.Matrix4().makeScale(.65,.65,.65)
      for(let i=0;i<shrubs.count;i++){grass.getMatrixAt(i*4,shrubMatrix);shrubs.setMatrixAt(i,shrubMatrix.multiply(shrink));grass.getColorAt(i*4,tint);shrubs.setColorAt(i,tint)}
      shrubs.computeBoundingSphere();details.add(shrubs)
      // Rock outcrops punctuate bends instead of an evenly spaced wall of identical peaks.
      if(random(start+stage.length)>.38&&!eventClearance(stage,route(stage,start+60).x,-start-60)){
        const d=start+60,r=route(stage,d),side=random(start+9)>.5?1:-1,x=r.x+side*(r.width/2+18)
        const cliff=new THREE.Mesh(rockGeo,rockMat);cliff.scale.set(7+random(start)*6,6+random(start+6)*14,9);cliff.position.set(x,terrainHeight(stage,x,-d)+cliff.scale.y*.25,-d);cliff.rotation.y=random(start+1)*4;chunk.add(cliff)
        this.obstacles.push({x,z:-d,y:terrainHeight(stage,x,-d),radius:cliff.scale.x*.85,height:cliff.scale.y})
      }
      if(stage.biome==='desert'||stage.biome==='alpine'||stage.biome==='night'){
        for(const side of [-1,1]){const mountain=new THREE.Mesh(ridgeGeo,rockMat);mountain.scale.set(40+random(start+side)*65,60+random(start+210)*100,45+random(start+3)*50);mountain.position.set(side*(155+random(start+100)*65),route(stage,start).y+mountain.scale.y*.28,-start+random(start+90)*75);mountain.rotation.y=random(start+8)*6;chunk.add(mountain)}
      }
      if(stage.id==='sunken-court'&&!eventClearance(stage,route(stage,start+45).x,-start-45))for(const side of [-1,1]){
        const d=start+45,r=route(stage,d),x=r.x+side*(r.width/2+5),y=terrainHeight(stage,x,-d)
        const column=new THREE.Mesh(new THREE.CylinderGeometry(.9,1.2,7,6),mat('#929886'));column.position.set(x,y+3.5,-d);column.rotation.z=side*random(start+6)*.12;chunk.add(column)
        const cap=new THREE.Mesh(new THREE.BoxGeometry(3,1,2.3),mat('#929886'));cap.position.set(x,y+7,-d);cap.rotation.z=column.rotation.z;chunk.add(cap)
        // Moss-darkened feet and fractured masonry remain outside the driving corridor.
        const plinth=new THREE.Mesh(new THREE.BoxGeometry(2.6,.5,2.8),mat('#687866'));plinth.position.set(x,y+.2,-d);details.add(plinth)
        if(random(start+side*21)>.55){const fragment=new THREE.Mesh(rockGeo,mat('#929886'));fragment.position.set(x+side*2,terrainHeight(stage,x+side*2,-d+2)+.35,-d+2);fragment.scale.set(1.1,.6,1.5);fragment.rotation.y=random(start+33)*6;details.add(fragment)}
        this.obstacles.push({x,z:-d,y,radius:1.2,height:8})
        if(random(start+17)>.5){const wall=new THREE.Mesh(new THREE.BoxGeometry(2,2.7,9),mat('#757e6c'));wall.position.set(x+side*3,y+1.3,-d+6);wall.rotation.y=side*.18;chunk.add(wall);this.obstacles.push({x:wall.position.x,z:wall.position.z,y,radius:3,height:3})}
      }
    }
    // A small set of reusable, locally bundled landmarks adds recognizable roadside life.
    // Every placement lives in the existing near-detail LOD and stays outside the driving line.
    const detailAt=(d:number,lateral:number,id:WorldAssetId,scale:number,heading=0)=>{
      const p=route(stage,d),sideX=p.x+p.nx*lateral,sideZ=p.z+p.nz*lateral
      if(eventClearance(stage,sideX,sideZ))return
      let nearest=this.chunks[0];for(const c of this.chunks)if((c.center+sideZ)**2<(nearest.center+sideZ)**2)nearest=c
      addPolyforkWorldAsset(nearest.details,id,new THREE.Vector3(sideX,terrainHeight(stage,sideX,sideZ),sideZ),scale,p.heading+heading)
    }
    const biome:string=stage.biome,alpine=biome==='alpine'||biome==='night',forest=biome==='forest'||biome==='jungle'
    const houseId:WorldAssetId=alpine?'alpine-chalet-47d59e':'adobe-colonial-farmhouse-cf13d8'
    for(let d=210;d<stage.length-80;d+=560){const r=route(stage,d),side=Math.floor(d/560)%2?1:-1,variant=Math.floor(d/560)%3,id:WorldAssetId=alpine&&variant===2?'log-cabin-4fac3b':houseId;detailAt(d,side*(r.width/2+21),id,alpine?.92:.82);for(const offset of [-4,4])detailAt(d+offset,side*(r.width/2+7),'wooden-fence-section-5f04b7',2.2)}
    if(alpine||forest)for(let d=85;d<stage.length-40;d+=260){const r=route(stage,d),side=Math.floor(d/260)%2?1:-1,tree=Math.floor(d/260)%3,id:WorldAssetId=tree===0?'young-pine-0d7695':tree===1?'tall-pine-tree-ab4108':'maple-tree-65fa12',scale=id==='tall-pine-tree-ab4108'?.9:id==='maple-tree-65fa12'?1.08:1.2+random(d+31)*.35;detailAt(d,side*(r.width/2+3.6),id,scale)}
    if(forest||alpine)for(let d=170;d<stage.length-50;d+=390){const r=route(stage,d),side=Math.floor(d/390)%2?1:-1,kind=Math.floor(d/390)%3,id:WorldAssetId=kind===0?'round-bush-cd2ac0':kind===1?'medium-rock-e08405':'fallen-log-1685fb';detailAt(d,side*(r.width/2+4.5),id,kind===2?.9:1,random(d+63)*Math.PI)}
    if(biome==='desert'||biome==='canyon')for(let d=230;d<stage.length-60;d+=510){const r=route(stage,d),side=Math.floor(d/510)%2?1:-1,id:WorldAssetId=Math.floor(d/510)%2?'creosote-bush-5b17d5':'medium-rock-e08405';detailAt(d,side*(r.width/2+4.8),id,id==='creosote-bush-5b17d5'?.62:1,random(d+71)*Math.PI)}
    if(biome==='coast')for(let d=240;d<stage.length-60;d+=450){const r=route(stage,d),side=Math.floor(d/450)%2?1:-1;detailAt(d,side*(r.width/2+4.2),'tamarisk-bush-ba4337',.58,random(d+27)*Math.PI)}
    if(biome==='village')for(let d=160;d<stage.length-80;d+=620){const r=route(stage,d),side=Math.floor(d/620)%2?1:-1;detailAt(d,side*(r.width/2+5.3),'street-sign-post-c621b4',.86,r.heading)}
    if(alpine||forest)for(let d=420;d<stage.length-50;d+=780){const r=route(stage,d),side=Math.floor(d/780)%2?1:-1;detailAt(d,side*(r.width/2+5.8),'trail-signpost-bd29a7',.94,r.heading)}
    for(let i=0;i<stage.gates.length;i+=2){const d=stage.gates[i],r=route(stage,d),side=i%4===0?1:-1;detailAt(d,side*(r.width/2+2.2),'spectator-d086fe',.92,r.heading?0:0)}
    for(const [i,d] of [0,...stage.gates].entries()){
      const r=route(stage,d),gate=new THREE.Group();gate.position.set(r.x,r.y,-d)
      for(const side of [-1,1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.2,5.5,.2),mat('#eee8d6'));p.position.set(side*r.width/2,2.75,0);gate.add(p)}
      const bar=new THREE.Mesh(new THREE.BoxGeometry(r.width+.2,.55,.2),mat(i===stage.gates.length?'#e74732':i===0?'#354d43':'#ece5cf'));bar.position.y=5.25;gate.add(bar)
      for(const side of [-1,1]){const banner=new THREE.Mesh(new THREE.BoxGeometry(.7,2,.12),mat(i===stage.gates.length?'#e74732':'#e9c982'));banner.position.set(side*(r.width/2+.65),2.8,0);gate.add(banner)}
      this.group.add(gate);if(i>0)this.gates.push(gate)
    }
    this.event=new RallyEvent(stage,high);this.group.add(this.event.group)
    for(const obstacle of this.obstacles){const bin=Math.floor(-obstacle.z/40);if(!this.bins.has(bin))this.bins.set(bin,[]);this.bins.get(bin)!.push(obstacle)}
  }
  query(z:number,x=0){
    if(this.folded)return this.folded.query(x,z)
    const bin=Math.floor(-z/40),cached=this.queryCache.get(bin);if(cached)return cached
    const nearby:Obstacle[]=[];for(let b=bin-1;b<=bin+1;b++)nearby.push(...(this.bins.get(b)??[]))
    // Keep each car's static neighborhood, rather than rebuilding when AI queries alternate.
    if(this.queryCache.size>=256)this.queryCache.clear()
    this.queryCache.set(bin,nearby);return nearby
  }
  update(x:number,y:number,z:number,dt:number,checkpoint:number){
    if(this.folded){this.folded.update(x,z,dt,checkpoint);return}
    this.wind.value+=dt;this.event?.update(z,dt)
    for(const chunk of this.chunks){chunk.group.visible=Math.abs(chunk.center+z)<430;chunk.details.visible=Math.abs(chunk.center+z)<145}
    for(const trees of this.treeLODs){const near=Math.abs(trees.center+z)<155;trees.near.visible=near;trees.far.visible=!near}
    this.gates.forEach((gate,i)=>{gate.visible=Math.abs(gate.position.z-z)<390;gate.scale.y=i<checkpoint?.88:1})
  }
}
