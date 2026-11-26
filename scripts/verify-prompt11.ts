import assert from 'node:assert/strict'
import * as THREE from 'three'
import { RallyRace } from '../lib/rally/rally-ai'
import { STAGES } from '../lib/rally/stages'
import { VEHICLES } from '../lib/rally/vehicles'
import { buildCar, disposeObject } from '../lib/rally/car-model'
import { loadSave, writeSave } from '../lib/rally/save'

// Every scaled body uses a closed opaque footwell, without covering the windshield.
for(const vehicle of VEHICLES){
  const model=buildCar(vehicle,'#d63d30');model.interior.visible=true;model.car.updateMatrixWorld(true)
  for(const seat of [model.driverSeat,model.wideSeat]){
    const origin=seat.getWorldPosition(new THREE.Vector3())
    for(const target of [new THREE.Vector3(seat.position.x,.35,seat.position.z),new THREE.Vector3(seat.position.x,.5,-.79),new THREE.Vector3(-.82,.65,seat.position.z),new THREE.Vector3(.82,.65,seat.position.z)]){
      const direction=model.interior.localToWorld(target).sub(origin).normalize()
      const ray=new THREE.Raycaster(origin,direction),hits=ray.intersectObject(model.interior,true)
      assert(hits.length>0,vehicle.id+' must enclose the lower cabin')
      const material=(hits[0].object as THREE.Mesh).material as THREE.Material
      assert(!material.transparent&&material.depthWrite,vehicle.id+' solid cabin material')
    }
    const forward=new THREE.Raycaster(origin,new THREE.Vector3(0,0,-1));assert.equal(forward.intersectObject(model.interior,true).length,0,vehicle.id+' windshield must remain open')
  }
  disposeObject(model.car)
}
const race=new RallyRace(STAGES[0],'hard')
for(let i=0;i<600;i++)race.advance(1/60,()=>[])
const restored=new RallyRace(STAGES[0],'hard',race.snapshot());assert.deepEqual(restored.snapshot(),race.snapshot())
for(let i=0;i<120;i++){race.advance(1/60,()=>[]);restored.advance(1/60,()=>[])}
assert.deepEqual(restored.racers.map(r=>r.checkpoint),race.racers.map(r=>r.checkpoint))
assert(restored.racers.every((r,i)=>Math.hypot(r.state.x-race.racers[i].state.x,r.state.z-race.racers[i].state.z)<.5))
const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)},configurable:true})
const save=loadSave();save.settings.aiDifficulty='hard';save.activeRun={stageId:STAGES[0].id,time:race.time,checkpoint:0,condition:100,launchTime:7,race:race.snapshot(),splits:[]};save.stageRecords[STAGES[0].id]={bestTime:70,completed:true,bestSplits:[12,23,35,48,60,70]};assert(writeSave(save));assert.deepEqual(loadSave(),save)
const measured=race.timing({distance:100,checkpoint:1,time:25,finish:false},[20],[18]);assert.equal(measured.delta,2);assert.equal(measured.sectorTime,5);assert.equal(measured.standings.length,5)
console.log('PASS: 16 opaque cockpit enclosures, both seats and open windshields; AI resume; saved difficulty, splits and opponents; measured HUD timing.')
