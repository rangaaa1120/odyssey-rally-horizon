import type { Vehicle } from './vehicles'
const ratios=[0,3.2,2.15,1.6,1.25,1,.82]
const limit=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export type Powertrain = { engineState:'off'|'starting'|'running';gear:number;targetGear:number;gearRatio:number;rpm:number;shiftTime:number;shiftCooldown:number;revMatch:number;clutch:number;transmission:'steady'|'upshift'|'downshift' }
export const createPowertrain=():Powertrain=>({engineState:'running',gear:1,targetGear:1,gearRatio:3.2,rpm:900,shiftTime:0,shiftCooldown:0,revMatch:0,clutch:1,transmission:'steady'})
export function updatePowertrain(s:Powertrain,speed:number,throttle:number,brake:number,wheelspin:number,v:Vehicle,dt:number){
  const redline=v.redline??7200,gears=v.gears??6,response=v.engineResponse??1,shiftDuration=v.shiftDuration??.22
  const wheelRPM=Math.abs(speed)/(2*Math.PI*(v.body==='utility'?.49:.43)*(v.visualScale??1))*60
  const rpmFor=(gear:number)=>wheelRPM*(ratios[Math.max(1,gear)]??3.2)*7.3*44/v.topSpeed
  s.shiftCooldown=Math.max(0,s.shiftCooldown-dt);s.revMatch=0
  if(s.shiftTime>0){
    s.shiftTime=Math.max(0,s.shiftTime-dt);s.clutch=.12
    if(s.transmission==='downshift')s.revMatch=Math.sin(Math.PI*(1-s.shiftTime/shiftDuration))*.45
    const target=limit(rpmFor(s.targetGear)+s.revMatch*500,900,redline-100)
    s.rpm+=(target-s.rpm)*(1-Math.exp(-dt*24))
    if(s.shiftTime===0){s.gear=s.targetGear;s.transmission='steady';s.shiftCooldown=.45}
  }else{
    s.clutch+=(1-s.clutch)*(1-Math.exp(-dt*18))
    if(speed<-.4||(Math.abs(speed)<.3&&brake>.1&&throttle<.1))s.gear=-1
    else if(speed>0||throttle>.1)s.gear=Math.max(1,s.gear)
    const target=limit(Math.max(900+throttle*1500,rpmFor(s.gear)+wheelspin*1400),900,redline)
    s.rpm+=(target-s.rpm)*(1-Math.exp(-dt*12*response))
    if(s.gear>0&&s.shiftCooldown===0){
      const next=s.rpm>redline*(6400/7200)&&s.gear<gears?s.gear+1:s.rpm<redline*(2600/7200)&&s.gear>1&&rpmFor(s.gear-1)<redline*(6200/7200)?s.gear-1:s.gear
      if(next!==s.gear){s.targetGear=next;s.shiftTime=shiftDuration;s.transmission=next<s.gear?'downshift':'upshift'}
    }
  }
  s.gearRatio=s.gear<0?3.2:ratios[s.gear];s.rpm=limit(s.rpm,0,redline)
}
