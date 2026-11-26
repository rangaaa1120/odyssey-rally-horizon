// Offline conversion of licensed, authored assets. No generated exterior surfaces.
import fs from 'node:fs';
import path from 'node:path';
import * as T from 'three';
import sharp from 'sharp';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.ProgressEvent=class ProgressEvent{constructor(type,init){this.type=type;Object.assign(this,init);}};
const base='asset-sources/vehicles';
const quat=n=>`${base}/quaternius/Realistic Car Pack - Nov 2018/OBJ/${n}.obj`;
const cosmo=n=>`${base}/cosmo/lowpoly_cars_free/GLTF/${n}.glb`;
const rgs=n=>`${base}/rgsdev/Free Low Poly Vehicles Pack by Rgsdev/${n}/${n}.fbx`;
export const manifest=[
 ['spec-01',cosmo('rally'),'hatch'],['swift-02',quat('NormalCar2'),'hatch'],
 ['rover-03',quat('SUV'),'heavy'],['apex-04',cosmo('ghini'),'prototype'],
 ['falcon-rs4',rgs('Hatchback'),'hatch'],['vortex-xr',quat('NormalCar1'),'sedan'],
 ['strada-hf',rgs('Sedan'),'box'],['auron-qr',cosmo('kamaro'),'box'],
 ['raven-911r',quat('SportsCar'),'gt'],['kairo-gt',cosmo('italia'),'gt'],
 ['titan-grx',quat('SportsCar2'),'sedan'],['raptor-gt',cosmo('fenyr'),'gt'],
 ['atlas-x4',rgs('Pickup'),'truck'],['terra-4x',cosmo('jeep'),'classic4x4'],
 ['ridgeback-x',`${base}/quaternius-pickup.glb`,'truck'],['overland-80',rgs('SUV'),'classic4x4'],
];
async function read(file){
 const bytes=fs.readFileSync(file);let scene,palettes=new Map(),original=[];
 if(file.endsWith('.obj')){
  scene=new OBJLoader().parse(bytes.toString());
  const mtl=fs.readFileSync(file.replace('.obj','.mtl'),'utf8'),colors=new Map();
  for(const part of mtl.split('newmtl ').slice(1)){const name=part.split(/\r?\n/)[0],kd=part.match(/Kd ([\d.]+) ([\d.]+) ([\d.]+)/);if(kd)colors.set(name,kd.slice(1).map(Number));}
  scene.traverse(m=>{if(m.isMesh)for(const mat of [].concat(m.material))mat.color.setRGB(...(colors.get(mat.name)??[.3,.3,.3]));});
 }else if(file.endsWith('.fbx')){
  scene=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 }else{
  const len=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+len)),bin=bytes.subarray(28+len);original=json.materials;
  for(let i=0;i<original.length;i++){
   const m=original[i],ti=m.pbrMetallicRoughness?.baseColorTexture?.index??m.emissiveTexture?.index;
   if(ti!==undefined){const im=json.images[json.textures[ti].source],bv=json.bufferViews[im.bufferView];const img=await sharp(bin.subarray(bv.byteOffset,bv.byteOffset+bv.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});palettes.set(m.name,img);}
  }
  json.materials=original.map(m=>({name:m.name,pbrMetallicRoughness:{baseColorFactor:m.pbrMetallicRoughness?.baseColorFactor??[1,1,1,1]}}));
  delete json.images;delete json.textures;delete json.samplers;delete json.extensionsRequired;
  json.buffers=[{uri:'data:application/octet-stream;base64,'+bin.toString('base64'),byteLength:bin.length}];
  scene=(await new GLTFLoader().parseAsync(JSON.stringify(json),'')).scene;
 }
 scene.updateMatrixWorld(true);return {scene,palettes};
}
const round=n=>Math.round(n*1e5)/1e5;
const data={},audit=[];
for(const [id,file,family] of manifest){
 const {scene,palettes}=await read(file),meshes=[];
 scene.traverse(m=>{if(m.isMesh)meshes.push(m);});
 const wheels=meshes.filter(m=>/wheel|tire/i.test(m.name)||/wheel|tire/i.test(m.parent?.name??''));
 const stats=meshes.map(m=>{const box=new T.Box3().setFromObject(m);return {name:m.name,min:box.min.toArray(),max:box.max.toArray(),materials:[].concat(m.material).map(x=>x.name),wheel:wheels.includes(m)};});
 audit.push({id,file,stats});
 if(process.argv.includes('--inspect'))continue;
 const parts=[];
 for(const m of meshes){
  const geom=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();geom.applyMatrix4(m.matrixWorld);
  const p=geom.getAttribute('position'),n=geom.getAttribute('normal'),uv=geom.getAttribute('uv');const materials=[].concat(m.material),groups=geom.groups.length?geom.groups:[{start:0,count:p.count,materialIndex:0}];
  const buckets=new Map();
  for(const group of groups){const mat=materials[group.materialIndex],palette=palettes.get(mat.name);
   for(let j=group.start;j<group.start+group.count;j+=3){
    let color=mat.color?.clone()??new T.Color(.4,.4,.4);
    if(palette&&uv){const u=(uv.getX(j)+uv.getX(j+1)+uv.getX(j+2))/3,v=(uv.getY(j)+uv.getY(j+1)+uv.getY(j+2))/3;const {width,height}=palette.info;const offset=(Math.min(height-1,Math.max(0,Math.floor(v*height)))*width+Math.min(width-1,Math.max(0,Math.floor(u*width))))*4;color.setRGB(palette.data[offset]/255,palette.data[offset+1]/255,palette.data[offset+2]/255,T.SRGBColorSpace);}
    let material=mat.name;
    if(id==='ridgeback-x'&&color.getHexString()==='444444'){
     const y=(p.getY(j)+p.getY(j+1)+p.getY(j+2))/3,z=(p.getZ(j)+p.getZ(j+1)+p.getZ(j+2))/3;
     if(y>1.15&&z>-.5&&z<1.5)material='Windows';
    }
    const key=material+'|'+color.getHexString();let b=buckets.get(key);if(!b){b={material,color:'#'+color.getHexString(),positions:[],normals:[]};buckets.set(key,b);}
    for(let k=j;k<j+3;k++){b.positions.push(round(p.getX(k)),round(p.getY(k)),round(p.getZ(k)));if(n)b.normals.push(round(n.getX(k)),round(n.getY(k)),round(n.getZ(k)));}
   }
  }
  parts.push({name:m.name,wheel:wheels.includes(m),surfaces:[...buckets.values()]});geom.dispose();
 }
 data[id]={file,family,parts};
}
fs.writeFileSync(`${base}/import-inspection.json`,JSON.stringify(audit,null,2));
if(!process.argv.includes('--inspect'))fs.writeFileSync('lib/rally/imported-vehicle-data.json',JSON.stringify(data));
console.log(JSON.stringify(audit,null,2));

