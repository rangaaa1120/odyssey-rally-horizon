// Input shaping has no time accumulator: release and direction changes reach physics immediately.
export function steeringDemand(axis:number,sensitivity=1){
  const value=Math.max(-1,Math.min(1,axis))
  const gain=Number.isFinite(sensitivity)?Math.max(.65,Math.min(1.35,sensitivity)):1
  return Math.max(-1,Math.min(1,Math.sign(value)*Math.pow(Math.abs(value),1.12)*gain))
}
export function steeringAuthority(speed:number,wheelbase:number,response=1){
  const v=Math.abs(speed)
  return v*Math.tan(steeringAngle(v,1,response,wheelbase))/wheelbase
}
// The same wheel angle drives the bicycle yaw demand and the visible front wheels.
export function steeringAngle(speed:number,input:number,response=1,wheelbase=2.5){
  const v=Math.abs(speed),lock=Math.min(.60/(1+(v/20)**1.7),Math.atan(12*wheelbase/Math.max(1,v*v)))
  return input*Math.min(.62,lock*response)
}
// Player assistance limits cornering demand, not input timing or the tire model.
// Digital buttons otherwise request ~1.2 g immediately, even on wet gravel.
// Keep low-speed lock and intentional handbrake rotation; AI retains its tune.
export function playerSteeringDemand(axis:number,speed:number,grip:number,wheelbase:number,response=1,sensitivity=1,handbrake=false){
  const demand=steeringDemand(axis,sensitivity)
  if(demand===0||handbrake)return demand
  const v=Math.abs(speed),fullLock=steeringAngle(v,1,response,wheelbase)
  // Let ordinary bends use more of the available tire authority. The earlier
  // high-speed taper made long bends feel reluctant even when grip was available.
  const fast=Math.max(0,Math.min(1,(v-14)/20))
  const corneringBudget=Math.min(12.25,9.5+3*Math.max(.3,Math.min(1.1,grip)))-4*fast
  const safeLock=Math.atan(corneringBudget*wheelbase/Math.max(1,v*v))
  const limit=Math.min(1,safeLock/Math.max(.001,fullLock))
  // Preserve small corrections; progressively soften only the outer input range.
  // Uniform scaling made precise analog corrections too weak on tight routes.
  return demand/Math.pow(1+(Math.pow(limit,-4)-1)*Math.pow(demand,4),.25)
}
