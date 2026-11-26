import assert from 'node:assert/strict'
import * as THREE from 'three'
import {RallyEffects} from '../lib/rally/effects'
import type {CarState} from '../lib/rally/physics'
import {STAGES,withEnvironment} from '../lib/rally/stages'

const base=STAGES[0]
const rain=withEnvironment(base,{weather:'rain',timeOfDay:'noon'})
const wetEffects=new RallyEffects(rain,false)
const wetPuddles=wetEffects.group.getObjectByName('rain-road-puddles') as THREE.InstancedMesh|null
assert(wetPuddles,'Rain stage creates pooled road puddles')
assert.equal(wetPuddles.count,18,'Android/low setting keeps the puddle pool bounded')
for(let i=0;i<wetPuddles.count;i++){
  const matrix=new THREE.Matrix4();wetPuddles.getMatrixAt(i,matrix)
  assert(matrix.elements.every(Number.isFinite),`puddle ${i} has a finite transform`)
  const elements=matrix.elements,width=Math.hypot(elements[0],elements[1],elements[2]),length=Math.hypot(elements[4],elements[5],elements[6])
  assert(width>0&&length>0,`puddle ${i} has visible dimensions`)
}

const clear=withEnvironment(base,{weather:'clear',timeOfDay:'noon'})
const clearEffects=new RallyEffects(clear,false)
assert.equal(clearEffects.group.getObjectByName('rain-road-puddles'),undefined,'Clear weather does not allocate puddles')

const openRain=withEnvironment({...base,openWorld:true},{weather:'rain',timeOfDay:'noon'})
const openEffects=new RallyEffects(openRain,false)
const openState={x:-1100,y:0,z:650,heading:0,vx:0,vz:0,vy:0,pitch:0,roll:0,speed:0,slip:0,grounded:true,condition:1,impact:0,stuck:0,surface:'tarmac',contacts:[],grip:1,wheelspin:0,throttle:0,brake:0,steering:0,yawRate:0} as unknown as CarState
openEffects.update(openState,1/60,false)
const openPuddles=openEffects.group.getObjectByName('rain-road-puddles') as THREE.InstancedMesh|null
assert(openPuddles,'Rainy open world creates a reusable local puddle pool')
for(let i=0;i<openPuddles.count;i++){
  const matrix=new THREE.Matrix4();openPuddles.getMatrixAt(i,matrix)
  assert(matrix.elements.every(Number.isFinite),`open-world puddle ${i} has a finite transform`)
}

console.log(`PASS: ${wetPuddles.count} bounded stage puddles, clear-weather allocation stays off, and open-world rain refreshes finite pooled instances.`)
