import assert from 'node:assert/strict'
import {createState,stepPhysics,STEP} from '../lib/rally/physics'
import {STAGES,route,type Stage} from '../lib/rally/stages'
import {VEHICLES} from '../lib/rally/vehicles'
import * as THREE from 'three'
import {RallyCamera} from '../lib/rally/camera'
import {terrainHeight} from '../lib/rally/stages'
const road:Stage={...STAGES[0],knots:[[0,0,0,12],[10000,0,0,12]],length:10000,jumps:[],camber:[],tarmac:[],mud:[]}
const neutral={throttle:0,brake:0,steer:0,handbrake:false}
for(const car of VEHICLES){
 const edge=createState(road);edge.x=6.1;edge.z=-100;edge.y=0;edge.speed=car.topSpeed*.95;edge.vz=-edge.speed
 const before=edge.speed;stepPhysics(edge,neutral,road,car,[])
 assert(before-edge.speed<1,car.id+' shoulder must not abruptly clamp speed')
 const flat={...road,knots:[[0,0,0,500],[10000,0,0,500]] as const}
 const s=createState(flat);s.z=-100;s.vz=-40;s.speed=40
 const rock={x:0,z:-111,y:0,radius:10,height:5}
 stepPhysics(s,neutral,flat,car,[rock]);assert(s.speed<10,car.id+' large rock is not skipped beyond 8 metres');assert(s.y===0&&s.vy===0)
 const reverse=createState(flat);for(let i=0;i<480;i++)stepPhysics(reverse,{...neutral,brake:1},flat,car,[])
 assert(reverse.speed<-2&&reverse.z>0,car.id+' brake engages reverse from rest')
 for(let i=0;i<600;i++)stepPhysics(reverse,{...neutral,throttle:1},flat,car,[])
 assert(reverse.speed>1,car.id+' throttle brakes reverse then drives forward')
 const sweep=createState(flat);sweep.z=-100;sweep.vz=-car.topSpeed;sweep.speed=car.topSpeed
 const post={x:0,z:-103,y:0,radius:.2,height:3}
 for(let i=0;i<60;i++)stepPhysics(sweep,{...neutral,throttle:1},flat,car,[post])
 assert(sweep.z>-103,car.id+' swept chassis cannot pass through a narrow post')
}
for(const stage of STAGES)for(let d=1;d<stage.length-1;d+=3){
 const r=route(stage,d),a=route(stage,d-.01),b=route(stage,d+.01),angle=-Math.atan2(b.x-a.x,.02)
 assert(Math.abs(r.heading-angle)<.002,'Analytic quick-route tangent: '+stage.id)
 assert(Math.abs(r.tx*r.nx+r.tz*r.nz)<1e-8)
 assert(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)<.3,'Continuous road '+stage.id)
}
console.log('PASS: 16-car shoulder continuity, large/narrow obstacle sweeps, grounded impact response, brake/reverse/forward transition; all quick-road tangents and continuity.')
for(const stage of STAGES)for(const mode of ['close','chase','far','hood','cinematic'] as const){
 const camera=new THREE.PerspectiveCamera(),rig=new RallyCamera(camera,mode),s=createState(stage)
 for(let i=0;i<180;i++){const r=route(stage,stage.length*.35+i*.25);Object.assign(s,{x:r.x,y:r.y,z:r.z,heading:r.heading,speed:15});rig.update(s,stage,[],1/60,false,i===0);assert(Number.isFinite(camera.position.length()+camera.quaternion.length()));assert(camera.position.y>=terrainHeight(stage,camera.position.x,camera.position.z)+.79,mode+' terrain clearance')}
}
console.log('PASS: five exterior cameras remain finite and clear of terrain through uphill/downhill curved sections on all ten quick stages.')
