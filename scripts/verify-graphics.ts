import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as THREE from 'three'
import {surfaceTextures,worldSurfaces,noise} from '../lib/rally/surface-materials'
import {treeCrown,naturalRock} from '../lib/rally/natural-assets'
import {RallyWorld} from '../lib/rally/world'
import {STAGES,withEnvironment,route} from '../lib/rally/stages'
import {CAMPAIGN_STAGES} from '../lib/rally/campaign-data'
import {disposeObject} from '../lib/rally/car-model'
import {graphicsPreset} from '../lib/rally/render-lighting'
import {RallyEffects} from '../lib/rally/effects'

const shaderChecks=new Set<string>()
function verifyShaders(root:THREE.Object3D,label:string){
 const materials=new Set<THREE.Material>()
 root.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Points)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)})
 for(const material of materials){
  if(material.onBeforeCompile===THREE.Material.prototype.onBeforeCompile)continue
  const base=THREE.ShaderLib[material instanceof THREE.PointsMaterial?'points':'standard']
  // These hooks only need source/uniforms; no WebGL context is required for this fixture.
  const shader={uniforms:{...base.uniforms},vertexShader:base.vertexShader,fragmentShader:base.fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader,{} as THREE.WebGLRenderer)
  for(const source of [shader.vertexShader,shader.fragmentShader])assert(!source.includes('\\n'),`${label}: shader injection must use real newlines, not literal backslash-n`)
  if('windTime' in shader.uniforms){assert(shader.vertexShader.includes('transformed.x+=sin(windTime'));shaderChecks.add(label+'-wind')}
  if('waterTime' in shader.uniforms){
   const vertex=shader.vertexShader.replace(/\s/g,''),wave=vertex.match(/([+-])cos\((position\.y\*([\d.]+)\+waterTime\*[\d.]+)\)\*([\d.]+)/),normal=vertex.match(/objectNormal\.y([+-])=sin\(([^)]+)\)\*([\d.]+)/)
   assert(wave&&normal,'Coast water displacement and normal Y expressions remain present')
   assert.equal(normal[2],wave[2],'Water normal uses the same wave phase as displacement')
   const expected=(wave[1]==='+'?1:-1)*Number(wave[3])*Number(wave[4]),actual=(normal[1]==='+'?1:-1)*Number(normal[3])
   assert(Math.abs(actual-expected)<.001,'Water normal Y must equal minus the displacement derivative (positive sine for a positive cosine wave)')
   shaderChecks.add('water')
  }
  if(material instanceof THREE.PointsMaterial){assert(shader.vertexShader.includes('vLife=aLife;'));assert(shader.fragmentShader.includes('diffuseColor.a*=vLife'));shaderChecks.add('dust')}
 }
}

const fingerprints=new Set<string>()
for(const kind of ['gravel','dirt','mud','tarmac','ground','rock','bark'] as const){
 const textures=surfaceTextures(kind),bytes=textures.map.image.data as Uint8Array
 assert.equal(textures.map.image.width,64);assert.equal(textures.map.colorSpace,THREE.SRGBColorSpace)
 fingerprints.add(createHash('sha256').update(bytes).digest('hex'))
 assert.equal(textures.bumpMap.colorSpace,THREE.NoColorSpace)
 for(const t of Object.values(textures))t.dispose()
}
assert.equal(fingerprints.size,7,'Surfaces use genuinely different authored textures')
assert.equal(noise(4,.2,4),noise(0,.2,4));assert.equal(noise(.3,4,16,4),noise(.3,0,16,4))
for(const species of ['pine','broadleaf','cactus'] as const){
 const hi=treeCrown(species,true),lo=treeCrown(species,false)
 const triangles=(g:THREE.BufferGeometry)=>(g.index?.count??g.attributes.position.count)/3
 assert(triangles(hi)<4200);assert(triangles(lo)<1000)
 if(species!=='cactus')assert(triangles(lo)<triangles(hi)*.45,'Meaningful foliage LOD reduction')
 assert(hi.attributes.color&&lo.attributes.color);hi.dispose();lo.dispose()
}
const rock=naturalRock();for(const v of rock.attributes.normal.array)assert(Number.isFinite(v));rock.dispose()
for(const source of [STAGES[0],STAGES[2],STAGES[4],STAGES[6],CAMPAIGN_STAGES[0],CAMPAIGN_STAGES[1],CAMPAIGN_STAGES[8]]){
 for(const high of [false,true]){
  const stage=withEnvironment(source,{weather:'stage',timeOfDay:'stage'}),world=new RallyWorld(stage,high),r=route(stage,stage.length*.25)
  verifyShaders(world.group,stage.path?'folded':'quick')
  world.update(r.x,r.y,r.z,1/60,0)
  let triangles=0,draws=0,roadGroups=0
  world.group.traverse(o=>{if(o instanceof THREE.Mesh){const p=o.geometry.attributes.position;for(const n of p.array)assert(Number.isFinite(n));if(o.geometry.groups.length>1&&Array.isArray(o.material))roadGroups++}})
  world.group.traverseVisible(o=>{if(o instanceof THREE.Mesh){const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3*(o instanceof THREE.InstancedMesh?o.count:1);draws+=g.groups.length||1}})
  assert(roadGroups>0,'Surface-specific road batches');assert(triangles<2400000,'Visible triangle budget: '+triangles);assert(draws<1700,'Bounded pre-frustum draw budget')
  console.log(stage.id,high?'high':'low',Math.round(triangles)+' pre-frustum triangles',draws+' batches')
  disposeObject(world.group)
 }
}
const effects=new RallyEffects(withEnvironment(STAGES[0],{weather:'stage',timeOfDay:'stage'}),false)
verifyShaders(effects.group,'effects');disposeObject(effects.group)
assert.deepEqual(shaderChecks,new Set(['quick-wind','folded-wind','water','dust']),'Exercise both world wind shaders, coast waves and tire-particle shaders')
assert(!graphicsPreset('low').shadows);assert(graphicsPreset('medium').shadows);assert(graphicsPreset('medium').shadowSize<graphicsPreset('high').shadowSize)
const dry=worldSurfaces(false),wet=worldSurfaces(true);assert(wet.roads[3].roughness<dry.roads[3].roughness)
for(const m of [...dry.roads,...wet.roads]){for(const value of Object.values(m))if(value instanceof THREE.Texture)value.dispose();m.dispose()}
console.log('PASS: distinct PBR surfaces, seamless periodic noise, detailed/LOD foliage, finite geometry, road material groups, bounded world cost, wet materials, shader injection/water normals and three graphics presets.')
