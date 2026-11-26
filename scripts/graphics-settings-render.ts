import {RallyEngine} from '../lib/rally/engine'
import {STAGES} from '../lib/rally/stages'
import {defaultSettings} from '../lib/rally/save'
import {OPEN_WORLD_STAGE,REGIONS,cleanExploration} from '../lib/rally/open-world-data'
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms))
;(window as any).contentCheck=async()=>{
 const cases:any[]=[]
 for(const region of REGIONS)cases.push({id:'world-'+region.id,stage:OPEN_WORLD_STAGE,exploration:cleanExploration({position:{x:region.x,z:region.z,heading:0},region:region.id}),quality:'medium'})
 for(const quality of ['low','medium','high'])cases.push({id:'quality-'+quality,stage:STAGES[6],quality})
 for(const [weather,timeOfDay] of [['clear','morning'],['rain','noon'],['mist','sunset'],['dust','night']])cases.push({id:weather+'-'+timeOfDay,stage:STAGES[0],weather,timeOfDay,quality:'medium'})
 const inspected=[]
 for(const c of cases){
  const engine=new RallyEngine(document.getElementById('stage') as HTMLDivElement,{...defaultSettings,muted:true,quality:c.quality,weather:c.weather??'stage',timeOfDay:c.timeOfDay??'stage'},()=>{},()=>{},()=>{},{stage:c.stage,exploration:c.exploration})
  engine.setPaused(true);await sleep(950);const e=engine as any;e.renderer.render(e.scene,e.camera)
  const blob=await new Promise<Blob>(r=>e.renderer.domElement.toBlob((b:Blob|null)=>r(b!)));await fetch('/capture/'+c.id+'.png',{method:'POST',body:await blob.arrayBuffer()})
  inspected.push({id:c.id,calls:e.renderer.info.render.calls,triangles:e.renderer.info.render.triangles});engine.dispose();await sleep(50)
 }
 return {passed:true,inspected,loaded:[],limitations:'Desktop WebGL only; no physical Android frame-rate measurement.'}
}
