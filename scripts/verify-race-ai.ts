import assert from 'node:assert/strict'
import { RallyRace } from '../lib/rally/rally-ai'
import { STAGES } from '../lib/rally/stages'
import { CAMPAIGN_STAGES } from '../lib/rally/campaign-data'
import { RallyWorld } from '../lib/rally/world'
import { disposeObject } from '../lib/rally/car-model'

const selected=process.argv.slice(2)
for(const stage of [...STAGES,...CAMPAIGN_STAGES].filter(s=>!selected.length||selected.includes(s.id))){
  const world=new RallyWorld(stage,false),race=new RallyRace(stage,'normal')
  for(let tick=0;tick<60*Math.max(400,stage.length/3)&&race.racers.some(r=>r.finish===null);tick++)race.advance(1/60,(z,x)=>world.query(z,x))
  console.log(stage.id,race.racers.map(r=>`${r.id}: ${r.checkpoint}/${stage.gates.length}, ${r.finish?.toFixed(1)??'UNFINISHED'}s, recoveries=${r.recoveries}, d=${r.distance.toFixed(0)}`).join(' | '))
  const restored=new RallyRace(stage,'normal',race.snapshot());assert.deepEqual(restored.snapshot(),race.snapshot())
  assert(race.racers.every(r=>r.finish!==null),stage.id+' opponents must finish via actual ordered gate crossings')
  assert(race.racers.every(r=>r.splits.length===stage.gates.length&&r.splits.every((t,i,a)=>i===0||t>a[i-1])))
  disposeObject(world.group)
}
