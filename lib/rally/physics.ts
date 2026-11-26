import { locateRoute, route, safePose, surfaceAt, terrainHeight, type Stage, type Surface } from './stages'
import type { Vehicle } from './vehicles'
import { createPowertrain, updatePowertrain, type Powertrain } from './powertrain'
import { steeringAngle } from './handling'
import {regionAt,WORLD_LIMIT} from './open-world-data'
export const STEP = 1/120
export type Input = { throttle:number; brake:number; steer:number; handbrake:boolean }
export type Obstacle = { x:number; z:number; y:number; radius:number; height:number }
export type CarState = Powertrain & { x:number;y:number;z:number;heading:number;vx:number;vz:number;vy:number;pitch:number;roll:number;speed:number;slip:number;grounded:boolean;condition:number;impact:number;stuck:number;surface:Surface;contacts:number[];grip:number;wheelspin:number;throttle:number;brake:number;steering:number;yawRate:number }
export const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n))
const followPedal=(current:number,target:number,dt:number,pressRate:number,releaseRate:number)=>{
  const demand=clamp(target,0,1),rate=demand>current?pressRate:releaseRate
  return current+(demand-current)*(1-Math.exp(-dt*rate))
}
export function createState(stage:Stage,checkpoint=0,condition=100):CarState {
  const pose=safePose(stage,checkpoint)
  return {...createPowertrain(),...pose,vx:0,vz:0,vy:0,pitch:0,roll:0,speed:0,slip:0,grounded:true,condition,impact:0,stuck:0,surface:stage.surface,contacts:[pose.y,pose.y,pose.y,pose.y],grip:.82,wheelspin:0,throttle:0,brake:0,steering:0,yawRate:0}
}
export class FixedClock {
  private accumulator=0
  advance(delta:number,step:()=>void) { this.accumulator+=clamp(delta,0,.1); while(this.accumulator>=STEP) {this.accumulator-=STEP;step()} return this.accumulator/STEP }
  reset(){this.accumulator=0}
}
export function stepPhysics(s:CarState, input:Input, stage:Stage, vehicle:Vehicle, obstacles:readonly Obstacle[], dt=STEP) {
  const oldX=s.x, oldZ=s.z, oldFloor=(s.contacts[0]+s.contacts[1]+s.contacts[2]+s.contacts[3])/4,wasGrounded=s.grounded
  s.impact*=Math.exp(-dt*8)
  s.surface=surfaceAt(stage,s.x,s.z)
  const r=locateRoute(stage,s.x,s.z), edge=clamp((r.separation-r.width/2+vehicle.width*.5)/vehicle.width,0,1),offroad=edge>.5
  const wet=stage.rain===true||stage.weather==='RAIN'
  const compound=vehicle.tireCompound==='grip'?(s.surface==='tarmac'?1.08:.94):vehicle.tireCompound==='loose'?(s.surface==='tarmac'?.95:1.10):1
  const sand=(stage.openWorld?regionAt(s.x,s.z).id==='desert':stage.biome==='desert')&&s.surface!=='tarmac'&&s.surface!=='mud'
  const traction=compound*(vehicle.tireTraction??1)*(s.surface==='tarmac'?(wet?.78:1.1):s.surface==='mud'?(wet?.38:.43):sand?(wet?.56:.65):s.surface==='dirt'?(wet?.57:.74):(wet?.64:.82))*(1+(vehicle.offroad-1)*edge)
  s.grip+=(traction-s.grip)*(1-Math.exp(-dt*7))
  // Pedal press and release feel direct while retaining a short, stable torque ramp.
  s.throttle=followPedal(s.throttle,input.throttle,dt,36,48);s.brake=followPedal(s.brake,input.brake,dt,44,56);s.steering=input.steer
  updatePowertrain(s,s.speed,s.throttle,s.brake,s.wheelspin,vehicle,dt)
  const sin=Math.sin(s.heading),cos=Math.cos(s.heading)
  let forward=-s.vx*sin-s.vz*cos, lateral=s.vx*cos-s.vz*sin
  const slope=(terrainHeight(stage,s.x-sin*1.5,s.z-cos*1.5)-terrainHeight(stage,s.x+sin*1.5,s.z+cos*1.5))/3
  if(s.grounded){
    const torque=.2+.8*Math.pow(1-clamp(Math.abs(forward)/vehicle.topSpeed,0,1),.8)
    const demand=s.throttle*vehicle.acceleration*.7*torque*(.85+.15*s.gearRatio/3.2)*s.clutch*Math.max(.72,s.condition/100)
    const available=(vehicle.tractionLimit??vehicle.acceleration)*.65*s.grip*(vehicle.drive==='FWD'?.93:vehicle.drive==='RWD'?.96:1)
    s.wheelspin+=(clamp((demand-available)/Math.max(1,available),0,1)-s.wheelspin)*(1-Math.exp(-dt*10))
    const acceleration=forward<-.5?s.throttle*vehicle.brake*s.grip:Math.min(demand,available)
    const brakeForce=vehicle.brake*(.35+.65*s.grip/1.1)
    const braking=s.brake*(forward>.5?brakeForce:forward>0?Math.min(brakeForce,forward/dt+5):8*s.grip)
    forward+=(acceleration-braking-slope*9.81)*dt
    const drag=(input.handbrake?8*s.grip:.28+1.42*edge)+(sand?.5:0)+(1-s.throttle)*.35+forward*forward*.00045
    forward=Math.sign(forward)*Math.max(0,Math.abs(forward)-drag*dt)
    // A shoulder crossing adds resistance, never an instantaneous speed clamp.
    const terrainLimit=vehicle.topSpeed*(1+(vehicle.offroad-1)*edge)
    forward-=Math.max(0,forward-terrainLimit)*(1-Math.exp(-dt*.8))
    forward=clamp(forward,-9,vehicle.topSpeed)
    const cornerLoad=clamp(Math.abs(s.steering*forward)/22,0,1)
    const oversteer=cornerLoad*(vehicle.drive==='RWD'?1.18:vehicle.drive==='FWD'?.82:1)*(1-s.grip*.65)*(s.throttle*.2+s.brake*.35*(vehicle.brakeRotation??1)+s.wheelspin*.2)
    const slipAngle=Math.atan2(lateral,Math.max(3,Math.abs(forward)))
    const drift= input.handbrake ? 1.3 : 1+Math.min(.18,oversteer)
    const gripBudget=clamp(s.grip*.9+.24,.5,1.2)
    const yawLimit=(3.2+8*gripBudget)/Math.max(8,Math.abs(forward))
    const requested=-forward*Math.tan(steeringAngle(forward,s.steering,vehicle.steerResponse??1,vehicle.wheelbase))/vehicle.wheelbase*drift
    // A friction budget gives progressive understeer. Slip feedback arrests runaway rotation,
    // but leaves enough rear slip for throttle / handbrake rotation and countersteering.
    const stability=input.handbrake?.08:.24+s.brake*.18
    const targetYaw=clamp(requested-slipAngle*stability,-yawLimit,yawLimit)
    // Tire response is quicker at corner-entry speeds, while high-speed yaw
    // remains damped. Handbrake rotation retains the original response.
    const turnResponse=input.handbrake?10:11+3/(1+(Math.abs(forward)/18)**2)
    s.yawRate+=(targetYaw-s.yawRate)*(1-Math.exp(-dt*turnResponse))
    const yaw=s.yawRate,turn=yaw*dt,oldForward=forward
    s.heading+=turn
    // Preserve world momentum while changing the local tire frame. Only tire
    // forces below bend the velocity; yaw must not rotate velocity for free.
    forward=forward*Math.cos(turn)-lateral*Math.sin(turn)
    lateral=oldForward*Math.sin(turn)+lateral*Math.cos(turn)
    const rearGrip=input.handbrake?.30:clamp(1-oversteer+s.brake*.12,.65,1.1)
    // Stronger low-speed tire bite and front loading under braking help the
    // velocity follow the nose. Releasing a slide regains grip progressively;
    // handbrake slip, compound and surface differences remain in the tire model.
    const tireBite=input.handbrake?1:1+.35/(1+(Math.abs(forward)/18)**2)+s.brake*.12
    lateral*=Math.exp(-vehicle.grip*s.grip*rearGrip*tireBite*dt)
    s.vx=-Math.sin(s.heading)*forward+Math.cos(s.heading)*lateral
    s.vz=-Math.cos(s.heading)*forward-Math.sin(s.heading)*lateral
  }else{
    s.yawRate*=Math.exp(-dt*3);s.heading+=(s.yawRate*.2-s.steering*.08)*dt
    s.pitch=clamp(s.pitch+(input.brake-input.throttle)*.16*dt,-.5,.5)
  }
  s.x+=s.vx*dt;s.z+=s.vz*dt
  const hs=Math.sin(s.heading),hc=Math.cos(s.heading)
  let index=0,total=0
  for(let side=-1;side<=1;side+=2)for(let axle=-1;axle<=1;axle+=2){
    const x=s.x+side*vehicle.width*.48*hc+axle*vehicle.wheelbase*.5*hs
    const z=s.z-side*vehicle.width*.48*hs+axle*vehicle.wheelbase*.5*hc
    const height=terrainHeight(stage,x,z)
    s.contacts[index++]=height;total+=height
  }
  const floor=total/4
  const groundPitch=Math.atan2((s.contacts[1]+s.contacts[3])-(s.contacts[0]+s.contacts[2]),2*vehicle.wheelbase)
  const groundRoll=Math.atan2((s.contacts[2]+s.contacts[3])-(s.contacts[0]+s.contacts[1]),2*vehicle.width)
  const floorVelocity=clamp((floor-oldFloor)/dt,-20,20)
  // Contact velocity comes from terrain motion, never from penetration repair.
  // A landing correction fed back as velocity used to kick the chassis off the
  // road repeatedly, disabling steering/traction on the following steps.
  const supported=wasGrounded&&s.y-floor<.12&&floorVelocity>=s.vy-Math.max(.3,9.81*dt)
  s.vy-=9.81*dt;s.y+=s.vy*dt
  if(supported||s.y<=floor){
    const landing=Math.max(0,-s.vy-3)
    if(!s.grounded && landing>0){s.impact=Math.min(1,landing/14);s.condition=Math.max(15,s.condition-landing*1.2/vehicle.suspension)}
    s.y=floor
    s.vy=floorVelocity
    s.grounded=true
  }else s.grounded=false
  if(s.grounded){
    const ease=1-Math.exp(-dt*9/vehicle.suspension)
    s.pitch+=(clamp(groundPitch+(input.brake-input.throttle)*.025,-.45,.45)-s.pitch)*ease
    s.roll+=(clamp(groundRoll-input.steer*Math.abs(forward)*.0018*(1+(vehicle.rideHeight??0)*3),-.4,.4)-s.roll)*ease
  }else s.roll*=Math.exp(-dt*1.5)
  let collided=false
  for(const obstacle of obstacles){
    const radius=obstacle.radius+vehicle.width*.5,reach=vehicle.wheelbase*.42
    if(Math.abs(obstacle.z-s.z)>radius+reach+Math.abs(s.z-oldZ)+.1 || s.y>obstacle.y+obstacle.height || s.y+1.4<obstacle.y)continue
    const dx=s.x-oldX,dz=s.z-oldZ,len=dx*dx+dz*dz
    let hit=Infinity,offset=0
    // Three swept discs approximate the chassis footprint without mesh queries.
    for(let probe=-1;probe<=1;probe++){
      const shift=probe*reach,ox=oldX+hs*shift-obstacle.x,oz=oldZ+hc*shift-obstacle.z,c=ox*ox+oz*oz-radius*radius,b=ox*dx+oz*dz,disc=b*b-len*c
      const t=c<0?0:len>1e-10&&disc>=0?(-b-Math.sqrt(disc))/len:Infinity
      if(t>=0&&t<=1&&t<hit){hit=t;offset=shift}
    }
    if(hit===Infinity)continue
    let nx=oldX+dx*hit+hs*offset-obstacle.x,nz=oldZ+dz*hit+hc*offset-obstacle.z,norm=Math.hypot(nx,nz)
    if(norm<.001){nx=1;nz=0;norm=1}
    nx/=norm;nz/=norm
    s.x=obstacle.x+nx*(radius+.03)-hs*offset;s.z=obstacle.z+nz*(radius+.03)-hc*offset;collided=true
    const impact=Math.max(0,-s.vx*nx-s.vz*nz)
    if(impact>0){s.vx+=nx*impact*1.08;s.vz+=nz*impact*1.08;const scrape=1-Math.min(.12,impact*.004);s.vx*=scrape;s.vz*=scrape;s.yawRate*=1-Math.min(.5,impact/40);s.condition=Math.max(15,s.condition-impact*.5);s.impact=Math.min(1,impact/22)}
  }
  if(collided&&s.grounded){let sum=0,i=0;for(let side=-1;side<=1;side+=2)for(let axle=-1;axle<=1;axle+=2){const h=terrainHeight(stage,s.x+side*vehicle.width*.48*hc+axle*vehicle.wheelbase*.5*hs,s.z-side*vehicle.width*.48*hs+axle*vehicle.wheelbase*.5*hc);s.contacts[i++]=h;sum+=h}s.y=sum/4;s.vy=0}
  s.speed=-s.vx*Math.sin(s.heading)-s.vz*Math.cos(s.heading)
  s.slip=Math.abs(lateral)
  s.stuck=input.throttle>.5&&Math.hypot(s.vx,s.vz)<1?s.stuck+dt:0
}
export function needsRecovery(s:CarState,stage:Stage){
  if(stage.openWorld)return !Number.isFinite(s.x+s.y+s.z+s.heading)||Math.abs(s.x)>WORLD_LIMIT||Math.abs(s.z)>WORLD_LIMIT||s.y<terrainHeight(stage,s.x,s.z)-15||terrainHeight(stage,s.x,s.z)<-2||Math.abs(s.roll)>1.5
  const r=locateRoute(stage,s.x,s.z)
  if(stage.path)return !Number.isFinite(s.x+s.y+s.z+s.heading)||r.separation>100||s.y<r.y-15||s.stuck>7||Math.abs(s.roll)>1.5
  return !Number.isFinite(s.x+s.y+s.z+s.heading) || Math.abs(s.x-r.x)>170 || s.z>65 || -s.z>stage.length+70 || s.y<r.y-15 || s.stuck>7 || Math.abs(s.roll)>1.5
}
