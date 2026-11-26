import * as THREE from 'three'
import type {Surface} from './stages'

export type SurfaceKind=Surface|'ground'|'rock'|'bark'|'sand'|'grass'|'foliage'|'wood'|'concrete'|'rubber'|'fabric'|'metal'|'paint'
export type TextureQuality='low'|'medium'|'high'
// Cache compressed bytes, not unbounded decoded GPU images. Each world/car owns its maps.
const files=new Map<string,Promise<Blob>>()
let activeLoads=0
const loadQueue:(()=>Promise<void>)[]=[]
function queueLoad(job:()=>Promise<void>){loadQueue.push(job);pumpLoads()}
function pumpLoads(){while(activeLoads<2&&loadQueue.length){activeLoads++;void loadQueue.shift()!().catch(()=>{/* Procedural fallback remains usable offline if an asset is damaged. */}).finally(()=>{activeLoads--;pumpLoads()})}}
export function textureResolution(kind:SurfaceKind,quality:TextureQuality){const large=['gravel','dirt','mud','tarmac','ground','rock','sand','grass'].includes(kind);return (large?1024:512)/(quality==='high'?1:quality==='medium'?2:4)}
function bundledMap(texture:THREE.DataTexture,kind:SurfaceKind,quality:TextureQuality,map:'albedo'|'surface'){
  if(kind==='paint'&&map==='albedo')return
  if(typeof document==='undefined'||typeof createImageBitmap==='undefined')return
  let disposed=false;texture.addEventListener('dispose',()=>{disposed=true})
  queueLoad(async()=>{
    if(disposed)return
    const url=`/materials/odyssey/${kind==='ground'?'dirt':kind}-${quality}-${map}.webp`
    let bytes=files.get(url)
    if(!bytes){bytes=fetch(url).then(r=>{if(!r.ok)throw new Error('Material unavailable: '+url);return r.blob()});files.set(url,bytes);bytes.catch(()=>files.delete(url))}
    const blob=await bytes;if(disposed)return
    const bitmap=await createImageBitmap(blob,{colorSpaceConversion:'none'})
    try{
      if(disposed)return
      const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height
      const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return
      ctx.drawImage(bitmap,0,0);const data=ctx.getImageData(0,0,bitmap.width,bitmap.height)
      texture.image={data:new Uint8Array(data.data.buffer),width:bitmap.width,height:bitmap.height};texture.needsUpdate=true
      texture.userData.asset=url;canvas.width=canvas.height=1
    }finally{bitmap.close()}
  })
}
const hash=(x:number,y:number)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295}
export function noise(x:number,y:number,period:number,periodY=period){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy)
  const h=(a:number,b:number)=>hash((a%period+period)%period,(b%periodY+periodY)%periodY)
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(h(ix,iy),h(ix+1,iy),sx),THREE.MathUtils.lerp(h(ix,iy+1),h(ix+1,iy+1),sx),sy)
}

/** Small seamless PBR tiles, constructed once per world; no per-frame synthesis. */
export function surfaceTextures(kind:SurfaceKind,size=64,quality:TextureQuality='medium'){
  const color=new Uint8Array(size*size*4),height=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,macro=noise(u*4,v*4,4),fine=noise(u*48,v*48,48),grain=hash(x,y)
    let h=.4+fine*.35,shade=.77+macro*.12+grain*.10,r=.93
    if(kind==='tarmac'){h=grain*.4+fine*.18;shade=.77+grain*.22;r=.86+grain*.12}
    if(kind==='gravel'){const stone=Math.max(0,(fine-.49)*3);h=.22+stone*.65+grain*.16;shade=.65+stone*.35+macro*.14;r=.83+grain*.16}
    if(kind==='dirt'||kind==='mud'){
      const rut=noise(u*16,v*4,16,4),clod=Math.pow(fine,3)
      h=.25+rut*.30+clod*(kind==='mud'?.25:.4);shade=kind==='mud'?.59+macro*.16+clod*.10:.7+macro*.18+clod*.18;r=kind==='mud'?.38+rut*.48:.83+grain*.15
    }
    if(kind==='ground'){h=.25+fine*.25+grain*.25;shade=.64+macro*.22+fine*.17;r=.98}
    if(kind==='sand'){const ripple=Math.sin(v*Math.PI*24+macro*3)*.05;h=.32+fine*.12+grain*.13+ripple;shade=.79+macro*.13+grain*.06+ripple;r=.96}
    if(kind==='grass'){const blade=noise(u*64,v*16,64,16);h=.3+blade*.35+grain*.15;shade=.62+macro*.2+blade*.2;r=.98}
    if(kind==='rock'){const strata=Math.sin(v*Math.PI*16+noise(u*8,v*8,8)*2)*.09;h=.35+macro*.18+fine*.3+strata;shade=.66+macro*.23+fine*.16+strata;r=.85+fine*.14}
    if(kind==='bark'){const ridge=noise(u*48,v*4,48,4);h=ridge*.75+fine*.15;shade=.48+ridge*.43+macro*.1;r=.95}
    const i=(y*size+x)*4,c=kind==='paint'?255:THREE.MathUtils.clamp(shade*255,0,255),b=THREE.MathUtils.clamp(h*255,0,255)
    color.set([c,kind==='ground'?Math.min(255,c*1.025):c,kind==='ground'?c*.94:c,255],i);height.set([b,b,b,255],i);rough.set([r*255,r*255,r*255,255],i)
  }
  const texture=(data:Uint8Array,srgb=false)=>{const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t}
  // StandardMaterial reads bump from R and roughness from G; one linear map serves both.
  for(let i=0;i<height.length;i+=4)height[i+1]=rough[i+1]
  const map=texture(color,true),surface=texture(height)
  bundledMap(map,kind,quality,'albedo');bundledMap(surface,kind,quality,'surface')
  return {map,bumpMap:surface,roughnessMap:surface}
}

export function worldSurfaces(wet:boolean,quality:TextureQuality='medium'){
  const cache=new Map<SurfaceKind,ReturnType<typeof surfaceTextures>>()
  const textures=(kind:SurfaceKind)=>{const key=kind==='ground'?'dirt':kind;if(!cache.has(key))cache.set(key,surfaceTextures(key,64,quality));return cache.get(key)!}
  const material=(kind:SurfaceKind,color='#ffffff',vertexColors=false)=>{
    const road=['tarmac','dirt','gravel','mud'].includes(kind)
    const m=new THREE.MeshStandardMaterial({color,vertexColors,...textures(kind),flatShading:kind==='rock',roughness:wet&&road?.48:.96,bumpScale:kind==='rock'?.014:kind==='bark'?.008:kind==='foliage'||kind==='grass'?0:kind==='mud'?.009:.004,metalness:0,envMapIntensity:wet&&road?.55:.18})
    // Multiplying two low roughness values made rainy roads look like mirrors.
    if(wet&&road){m.roughnessMap=null;m.roughness=kind==='tarmac'?.56:kind==='mud'?.64:.74}
    // Preserve material/vertex palettes while keeping small texture detail quiet.
    // Reuses the existing map sample; no extra textures or rendering passes.
    m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb *= mix(vec3(.87),sampledDiffuseColor.rgb,.12)/max(sampledDiffuseColor.rgb,vec3(.025));
      #endif
    `);if(kind==='foliage')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight += diffuseColor.rgb * .13;\n#include <opaque_fragment>')}
    return m
  }
  const roadKinds:SurfaceKind[]=['gravel','dirt','mud','tarmac','ground']
  const roads=roadKinds.map(kind=>material(kind,'#ffffff',true))
  return {material,roads,roadIndex:(surface:Surface)=>roadKinds.indexOf(surface)}
}
