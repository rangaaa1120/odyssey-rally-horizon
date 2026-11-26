/* Original ODYSSEY material authoring. Deterministic periodic fields, cellular stones,
 * stratified rock and authored tread/wood/weave structures; no downloaded assets.
 * Offline generation only: gameplay never synthesizes the high-resolution images. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),sharp=require('sharp')
const root=path.join(__dirname,'..','public'),dir=path.join(root,'materials','odyssey')
const kinds=['gravel','dirt','mud','tarmac','rock','bark','sand','grass','foliage','wood','concrete','rubber','fabric','metal','paint']
const large=new Set(['gravel','dirt','mud','tarmac','ground','rock','sand','grass'])
const hash=(x,y)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295}
const mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x)),fract=x=>x-Math.floor(x)
function noise(x,y,p,q=p){const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy,s=a*a*(3-2*a),t=b*b*(3-2*b),h=(i,j)=>hash((i%p+p)%p,(j%q+q)%q);return mix(mix(h(ix,iy),h(ix+1,iy),s),mix(h(ix,iy+1),h(ix+1,iy+1),s),t)}
function stone(u,v,n){const x=u*n,y=v*n,ix=Math.floor(x),iy=Math.floor(y);let d=9,second=9,tone=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const hx=(ix+a+n)%n,hy=(iy+b+n)%n,dx=x-(ix+a+.18+hash(hx,hy)*.64),dy=y-(iy+b+.18+hash(hx+97,hy)*.64),dd=dx*dx+dy*dy;if(dd<d){second=d;d=dd;tone=hash(hx+417,hy)}else if(dd<second)second=dd}return [Math.sqrt(d),Math.sqrt(second)-Math.sqrt(d),tone]}
async function textures(){
 fs.mkdirSync(dir,{recursive:true});const manifest=[]
 // Ground uses the dirt atlas in the renderer; do not ship duplicate payloads.
 for(const tier of ['high','medium','low'])for(const map of ['albedo','surface']){const unused=path.join(dir,`ground-${tier}-${map}.webp`);if(fs.existsSync(unused))fs.unlinkSync(unused)}
 for(const kind of kinds){
  const size=large.has(kind)?1024:512,albedo=Buffer.alloc(size*size*3),surface=Buffer.alloc(size*size*3)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=x/size,v=y/size,macro=noise(u*4,v*4,4),detail=noise(u*64,v*64,64),grain=hash(x,y),s=stone(u,v,kind==='gravel'?32:kind==='rock'?7:20)
   let shade=.78+macro*.15+detail*.06,h=.3+detail*.25,r=.94,warm=0
   if(kind==='gravel'){const edge=clamp(s[1]*14)*clamp((.31+s[2]*.14-s[0])*22),pebble=clamp(1-s[0]*1.9)*edge;h=.18+pebble*.68+grain*.055;shade=.59+macro*.09+detail*.04+edge*(.10+s[2]*.18)+grain*.035;warm=(s[2]-.5)*.025;r=.79+grain*.18}
   if(kind==='dirt'||kind==='mud'||kind==='ground'){
    const rut=(Math.exp(-(((u-.27)/.045)**2))+Math.exp(-(((u-.73)/.045)**2))),tread=clamp(Math.cos((v*18+u*4)*Math.PI*2)*6)*rut,pebble=s[0]<.15?(.15-s[0])*2:0,puddle=kind==='mud'?clamp((macro-.53)*6):0
    h=.32+detail*.21+pebble-tread*.11-puddle*.2;shade=.76+macro*.16+detail*.08-rut*.09+pebble*.4-puddle*.24;r=kind==='mud'?.86-puddle*.65:.94;warm=.02
   }
   if(kind==='tarmac'){const fissure=clamp((.025-s[1])*25)*clamp((macro-.45)*6);shade=.79+grain*.15+detail*.08-fissure*.26;h=.32+grain*.14-fissure*.2;r=.8+grain*.16}
   if(kind==='rock'){const strata=Math.sin(v*Math.PI*24+noise(u*6,v*6,6)*2),edge=clamp(s[1]*18);shade=.59+s[2]*.16+edge*.15+strata*.05;h=.22+edge*.37+detail*.16+strata*.08;warm=(macro-.5)*.13;r=.82+detail*.16}
   if(kind==='bark'||kind==='wood'){const ridge=noise(u*(kind==='bark'?48:32),v*4,kind==='bark'?48:32,4),fibres=Math.sin(u*Math.PI*192+noise(u*8,v*8,8)*8);h=.15+ridge*.6+fibres*.05;shade=.52+ridge*.36+fibres*.035+macro*.07;warm=.05;if(kind==='wood'){const gap=fract(u*4)<.018;h=gap?.06:h;shade=gap?.23:shade+.08}r=.94}
   if(kind==='sand'){const ripple=Math.sin(v*Math.PI*32+noise(u*4,v*4,4)*3);h=.35+ripple*.1+grain*.06;shade=.86+ripple*.055+macro*.05+grain*.03;warm=.02}
   if(kind==='grass'||kind==='foliage'){const blade=Math.abs(Math.sin((u*48+noise(u*8,v*8,8)*2)*Math.PI*2))*noise(u*64,v*16,64,16),vein=Math.abs(Math.sin((u+v)*Math.PI*32));h=.2+blade*.45;shade=.61+macro*.18+blade*.22+(kind==='foliage'?vein*.06:0);warm=-.025}
   if(kind==='concrete'){const pits=grain>.985?.2:0,seam=fract(u*2)<.008||fract(v*2)<.008;shade=.83+macro*.1+detail*.05-pits-(seam?.16:0);h=.45+detail*.08-pits-(seam?.15:0);r=.9}
   if(kind==='rubber'){const rib=Math.abs(Math.sin(u*Math.PI*48+Math.sin(v*Math.PI*4)));shade=.83+detail*.08+rib*.06;h=.36+rib*.12;r=.87+detail*.12}
   if(kind==='fabric'){const weave=(Math.sin(u*Math.PI*128)*Math.cos(v*Math.PI*128)+1)*.5;shade=.73+weave*.22;h=.25+weave*.35;r=.97}
   if(kind==='metal'){const brush=noise(u*256,v*4,256,4);shade=.85+brush*.13;h=.4+brush*.07;r=.48+brush*.26}
   if(kind==='paint'){shade=.985+grain*.015;h=.48+grain*.025;r=.72+grain*.18}
   const i=(y*size+x)*3;albedo[i]=255*clamp(shade+warm);albedo[i+1]=255*clamp(shade);albedo[i+2]=255*clamp(shade-warm);surface[i]=255*clamp(h);surface[i+1]=255*clamp(r);surface[i+2]=255
  }
  const tiers=['rubber','fabric','metal','paint'].includes(kind)&&kind!=='metal'?[['low',4]]:[['high',1],['medium',2],['low',4]]
  // Remove only known, generated variants that the runtime never requests.
  if(tiers.length===1)for(const tier of ['medium','high'])for(const map of ['albedo','surface']){const unused=path.join(dir,`${kind}-${tier}-${map}.webp`);if(fs.existsSync(unused))fs.unlinkSync(unused)}
  for(const [tier,div] of tiers)for(const [name,data] of [['albedo',albedo],['surface',surface]]){
   const resolution=size/div,file=`${kind}-${tier}-${name}.webp`,output=path.join(dir,file)
   if(kind==='paint'&&name==='albedo'){if(fs.existsSync(output))fs.unlinkSync(output);continue} // Paint tint is already a material color.
   // Color is high quality lossy WebP; packed linear height/roughness is lossless.
   await sharp(data,{raw:{width:size,height:size,channels:3}}).resize(resolution,resolution).webp(name==='surface'?{lossless:true,effort:5}:{quality:91,effort:5}).toFile(output)
   const bytes=fs.readFileSync(output);manifest.push({url:`/materials/odyssey/${file}`,kind,tier,map:name,width:resolution,height:resolution,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),encoding:name==='surface'?'WebP lossless (R height/G roughness)':'WebP quality 91 sRGB'})
  }
  console.log('Rendered',kind)
 }
 return manifest
}
async function ambience(){
 const folder=path.join(root,'audio','ambience');fs.mkdirSync(folder,{recursive:true});const result=[],rate=22050,duration=20,n=rate*duration
 for(const kind of ['forest','coast','highlands','desert','valley','night']){
  const data=new Float64Array(n);let slow=0,fast=0,rng=0x4f445953+kind.length*17
  for(let i=0;i<n;i++){rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;const white=(rng>>>0)/2147483648-1,t=i/rate;slow=slow*.995+white*.005;fast=fast*.76+white*.24;const wind=.36+.2*Math.sin(t*Math.PI*2/10)+.12*Math.sin(t*Math.PI*2/4)
   data[i]=kind==='coast'?fast*(.12+.10*Math.cos(t*Math.PI*2/5))+slow*.45:kind==='highlands'||kind==='desert'?slow*wind*1.6+fast*.008:slow*.4+fast*.013
   if(kind==='night')data[i]+=Math.sin(t*2*Math.PI*3200)*Math.pow(Math.max(0,Math.sin(t*2*Math.PI*3.2)),12)*(.012+.01*Math.sin(t*2*Math.PI/5))
  }
  // Authored distant bird phrases, never on the loud engine frequency band.
  if(['forest','valley','coast'].includes(kind))for(let call=0;call<(kind==='forest'?13:5);call++){
   const start=(.8+hash(call,kind.length)*17)*rate,len=Math.floor(rate*(kind==='coast'?.8:.22)),base=kind==='coast'?850:1900+hash(call,99)*1200;let phase=0
   for(let j=0;j<len&&start+j<n;j++){const t=j/len;phase+=2*Math.PI*(base+Math.sin(t*Math.PI*2)*base*.16+t*base*.12)/rate;data[Math.floor(start+j)]+=Math.sin(phase)*Math.sin(t*Math.PI)**2*(kind==='coast'?.035:.045)}
  }
  const pcm=Buffer.alloc(44+n*2);pcm.write('RIFF');pcm.writeUInt32LE(36+n*2,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(rate,24);pcm.writeUInt32LE(rate*2,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(n*2,40)
  // Quiet loop boundaries with no waveform discontinuity/click.
  for(let i=0;i<n;i++){const edge=Math.min(1,i/(rate*.12),(n-1-i)/(rate*.12));pcm.writeInt16LE(Math.round(Math.max(-.95,Math.min(.95,data[i]*edge))*32767),44+i*2)}
  const file=path.join(folder,kind+'.wav');fs.writeFileSync(file,pcm);result.push({url:`/audio/ambience/${kind}.wav`,bytes:pcm.length,duration,sampleRate:rate,channels:1,sha256:crypto.createHash('sha256').update(pcm).digest('hex')})
 }
 return result
}
;(async()=>{const materials=await textures(),audio=await ambience();fs.writeFileSync(path.join(root,'content-manifest.json'),JSON.stringify({version:1,license:'Original procedural ODYSSEY assets; no third-party source assets',materials,audio},null,2));console.log('Done:',materials.length,'material maps,',audio.length,'ambient loops')})().catch(e=>{console.error(e);process.exitCode=1})
