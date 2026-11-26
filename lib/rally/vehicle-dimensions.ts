import type {Vehicle} from './vehicles'

// World/model convention: metres, +Y up, -Z forward, +X driver's right.
// The car and steering pivots stay unscaled. Only authored shell surfaces are
// stretched; circular wheel geometry never inherits a non-uniform transform.
export const SHELL_AXLE=1.25
export const SHELL_TRACK=.912 // width * .48, exactly the physics contact convention
export function vehicleDimensions(vehicle:Vehicle){
  const height=vehicle.visualScale??1,radius=vehicle.body==='utility'?.49:.43
  return {x:vehicle.width/1.9,y:height,z:vehicle.wheelbase/2.5,
    halfTrack:vehicle.width*.48,halfWheelbase:vehicle.wheelbase*.5,
    radius,radiusWorld:radius*height,zRatio:height/(vehicle.wheelbase/2.5)}
}
