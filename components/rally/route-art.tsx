import { route, type Stage } from '@/lib/rally/stages'

export function RouteArt({stage}:{stage:Stage}){
  const samples=Array.from({length:50},(_,i)=>route(stage,i/49*stage.length))
  const min=Math.min(...samples.map(p=>p.y)),max=Math.max(...samples.map(p=>p.y))
  const points=samples.map((p,i)=>`${i/49*260},${65-(p.y-min)/Math.max(10,max-min)*45}`).join(' ')
  return <svg className="route-art" viewBox="0 0 260 88" role="img" aria-label={`${stage.name} elevation profile`} style={{color:stage.rock,background:stage.sky}}>
    <path d="M0 66 28 24 52 48 86 9 125 52 158 27 191 54 224 17 260 46V88H0Z" fill="currentColor" opacity=".32"/>
    <polygon points={`0,88 ${points} 260,88`} fill={stage.ground}/>
    <polyline points={points} fill="none" stroke="#f5deaa" strokeWidth="2.5" strokeLinejoin="round"/>
    <circle cx="3" cy={65-(samples[0].y-min)/Math.max(10,max-min)*45} r="3" fill="#e84630"/>
    <text x="12" y="82" fill="#fff6e4" fontSize="8" letterSpacing="2">{stage.biome.toUpperCase()} / {(stage.length/1000).toFixed(1)} KM</text>
  </svg>
}
