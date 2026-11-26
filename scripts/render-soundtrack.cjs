/* Original ODYSSEY score. Offline, deterministic synthesis; no runtime music generation.
   Run with node scripts/render-soundtrack.cjs. All melodies/arrangements authored here. */
const fs=require('node:fs'),path=require('node:path')
const dir=path.join(__dirname,'../public/audio/odyssey');fs.mkdirSync(dir,{recursive:true})
const rate=22050,TAU=2*Math.PI
const melody=[[76,-1,79,-1,81,-1,79,76,-1,-1,74,-1,72,-1,74,-1],[72,-1,76,-1,77,-1,76,-1,72,-1,69,-1,72,-1,-1,-1],[76,-1,79,-1,84,-1,83,79,76,-1,-1,-1,74,-1,76,-1],[74,-1,79,-1,81,79,77,-1,74,-1,71,-1,74,-1,-1,-1],[81,-1,79,76,-1,-1,72,-1,76,-1,79,-1,81,-1,-1,-1],[77,-1,76,-1,72,-1,69,-1,72,-1,76,-1,77,76,72,-1],[77,-1,81,-1,84,-1,81,-1,77,-1,74,-1,72,-1,74,-1],[74,-1,71,-1,67,-1,71,-1,74,-1,76,-1,79,-1,76,-1]]
const arrangements=[['menu',92,.25],['garage',104,.38],['road',120,.65],['intense',132,.9],['finale',124,1],['results',108,.5]]
for(const [name,bpm,energy] of arrangements){
  const step=60/bpm/4,bars=name==='results'?8:16,length=Math.round(bars*16*step*rate),pcm=new Float32Array(length)
  let seed=0x4f445953
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/2147483648-1}
  const add=(time,duration,volume,note,voice)=>{
    const start=Math.round(time*rate),count=Math.round(duration*rate),hz=440*2**((note-69)/12)
    let filtered=0
    for(let i=0;i<count;i++){
      const t=i/rate,p=TAU*hz*t,fade=Math.min(1,t/(voice==='pad'?.3:.008))*Math.min(1,(duration-t)/.08)
      let v=0
      if(voice==='pad')v=(Math.sin(p)+.35*Math.sin(p*1.003)+.12*Math.sin(p*2))*.5
      else if(voice==='lead')v=(Math.sin(p)+.22*Math.sin(2*p)+.1*Math.sin(3*p))*Math.exp(-t*3)
      else if(voice==='guitar')v=Math.tanh((Math.sin(p)+.45*Math.sin(p*2)+.22*Math.sin(p*3))*2)*Math.exp(-t*7)
      else if(voice==='bass')v=(Math.sin(p)+.18*Math.sin(p*2))*Math.exp(-t*4)
      else if(voice==='kick')v=Math.sin(TAU*(45*t+60*.03*(1-Math.exp(-t/.03))))*Math.exp(-t*20)
      else {const n=random();filtered+=.15*(n-filtered);v=(voice==='hat'?n-filtered:n*.65+Math.sin(TAU*180*t)*.3)*Math.exp(-t*(voice==='hat'?90:23))}
      pcm[(start+i)%length]+=v*volume*fade
      // Quiet, tempo-locked stereo-free echo; tails wrap for a seamless loop.
      if(voice==='lead')pcm[(start+i+Math.round(step*3*rate))%length]+=v*volume*.2*fade
    }
  }
  for(let bar=0;bar<bars;bar++){
    const roots=name==='results'?[48,43,45,41,48,43,41,48]:[45,41,48,43,45,41,50,43]
    const root=roots[bar%8],third=root%12===9||root%12===2?3:4,at=bar*16*step
    for(const interval of [0,third,7])add(at,step*17,.055,root+12+interval,'pad')
    for(let n=0;n<16;n++){
      const t=at+n*step
      if(n%4===0||energy>.6&&n%4===2)add(t,step*2,.18,root-12,'bass')
      if(energy>.6&&n%2===0){add(t,step*1.6,.055*energy,root,'guitar');add(t,step*1.6,.04*energy,root+7,'guitar')}
      const note=melody[bar%8][n]
      if(note>=0&&(name!=='garage'||n%4===0))add(t,step*(n%4===0?3.5:1.8),.095,note+(name==='finale'&&bar>=8?12:0),'lead')
      if(n===0||n===8||energy>.6&&(n===6||n===11))add(t,.35,.38*energy,0,'kick')
      if(n===4||n===12)add(t,.2,.18*energy,0,'snare')
      if(n%2===0||energy>.8&&bar%4===3)add(t,.08,.07*energy,0,'hat')
    }
  }
  const wav=Buffer.alloc(44+length*2)
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(length*2,40)
  let peak=0;for(const sample of pcm)peak=Math.max(peak,Math.abs(sample))
  const gain=.65/Math.max(.65,peak)
  for(let i=0;i<length;i++)wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,pcm[i]*gain))*32767),44+i*2)
  fs.writeFileSync(path.join(dir,name+'.wav'),wav)
  console.log(`${name}: ${(length/rate).toFixed(1)}s, ${(wav.length/1024).toFixed(0)} KiB`)
}
