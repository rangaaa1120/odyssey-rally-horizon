import { CatmullRomCurve3, Vector3 } from 'three'
export type PathPoint={d:number;x:number;y:number;z:number;width:number}
export type Path=readonly PathPoint[]
type Index={bins:Map<string,number[]>; neighborhoods:Map<string,number[]>}
const indexes=new WeakMap<Path,Index>()
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
// Authored control points, baked once to a distance-addressed road. No runtime generation.
export function makePath(points:readonly (readonly [number,number])[],scale:number,height:(t:number)=>number,width:number):Path{
  const curve=new CatmullRomCurve3(points.map(([x,z],i)=>new Vector3(x*scale,height(i/(points.length-1)),z*scale)),false,'centripetal')
  curve.arcLengthDivisions=points.length*40
  const count=Math.ceil(curve.getLength()/2),samples=curve.getSpacedPoints(count)
  let distance=0
  return samples.map((p,i)=>{if(i)distance+=Math.hypot(p.x-samples[i-1].x,p.z-samples[i-1].z);return {d:distance,x:p.x,y:p.y,z:p.z,width:width+(Math.sin(i/count*Math.PI*8)+1)*.8}})
}
function indexPath(path:Path){
  let index=indexes.get(path);if(index)return index
  const bins=new Map<string,number[]>()
  for(let i=0;i<path.length-1;i++){
    const a=path[i],b=path[i+1]
    for(let x=Math.floor(Math.min(a.x,b.x)/40);x<=Math.floor(Math.max(a.x,b.x)/40);x++)for(let z=Math.floor(Math.min(a.z,b.z)/40);z<=Math.floor(Math.max(a.z,b.z)/40);z++){
      const key=x+','+z;if(!bins.has(key))bins.set(key,[]);bins.get(key)!.push(i)
    }
  }
  index={bins,neighborhoods:new Map()};indexes.set(path,index);return index
}
function interpolate(path:Path,i:number,t:number){
  const a=path[i],b=path[i+1],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1
  return {x:a.x+dx*t,z:a.z+dz*t,y:a.y+(b.y-a.y)*t,width:a.width+(b.width-a.width)*t,distance:a.d+(b.d-a.d)*t,tx:dx/n,tz:dz/n,nx:-dz/n,nz:dx/n,heading:Math.atan2(-dx,-dz)}
}
export function samplePath(path:Path,d:number){
  let lo=0,hi=path.length-1
  while(lo+1<hi){const mid=(lo+hi)>>1;if(path[mid].d<=d)lo=mid;else hi=mid}
  const i=Math.min(lo,path.length-2),a=path[i],b=path[i+1]
  return interpolate(path,i,(d-a.d)/(b.d-a.d))
}
export function projectPath(path:Path,x:number,z:number){
  const {bins,neighborhoods}=indexPath(path),bx=Math.floor(x/40),bz=Math.floor(z/40),key=bx+','+bz
  let candidates=neighborhoods.get(key)
  if(!candidates){
    candidates=[]
    for(let ix=bx-1;ix<=bx+1;ix++)for(let iz=bz-1;iz<=bz+1;iz++)candidates.push(...(bins.get(ix+','+iz)??[]))
    // Preserve candidate order and projection math; only cache the immutable lookup.
    if(neighborhoods.size>=512)neighborhoods.clear()
    neighborhoods.set(key,candidates)
  }
  let best=Infinity,bestIndex=0,bestT=0
  const examine=(i:number)=>{const a=path[i],b=path[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1),dist=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2;if(dist<best){best=dist;bestIndex=i;bestT=t}}
  for(const i of candidates)examine(i)
  if(best===Infinity){
    let seed=0,nearest=Infinity
    for(let i=0;i<path.length;i+=16){const p=path[i],d=(x-p.x)**2+(z-p.z)**2;if(d<nearest){nearest=d;seed=i}}
    for(let i=Math.max(0,seed-18);i<Math.min(path.length-1,seed+18);i++)examine(i)
  }
  const r=interpolate(path,bestIndex,bestT)
  return {...r,lateral:(x-r.x)*r.nx+(z-r.z)*r.nz,separation:Math.sqrt(best)}
}
