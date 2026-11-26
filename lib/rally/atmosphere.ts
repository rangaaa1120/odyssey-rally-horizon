import * as THREE from 'three'
import type { Stage } from './stages'
import { noise } from './surface-materials'

// One unlit sky mesh: no full-screen post-processing or texture downloads.
export function createAtmosphere(stage: Stage) {
  const night = stage.timeOfDay === 'night', sunset = stage.timeOfDay === 'sunset', morning = stage.timeOfDay === 'morning', noon = stage.timeOfDay === 'noon'
  const heavyRain = stage.weather === 'HEAVY_RAIN'
  const rain = heavyRain || stage.weather === 'RAIN'
  const cloudy = stage.weather === 'CLOUDY'
  const mist = stage.weather === 'MIST', dust = stage.weather === 'DUST'
  const overcast = rain || cloudy || mist
  const horizon = new THREE.Color(stage.sky)
  if(morning)horizon.lerp(new THREE.Color('#ffe0b1'),.34)
  if(noon)horizon.lerp(new THREE.Color('#e1f4e8'),.18)
  if(sunset)horizon.lerp(new THREE.Color('#ffc08a'),.4)
  if(cloudy)horizon.lerp(new THREE.Color('#d5e1dc'),.16)
  if(rain)horizon.lerp(new THREE.Color('#d2e0df'),heavyRain?.2:.14)
  if(mist)horizon.lerp(new THREE.Color('#e0eadc'),.32)
  if(dust)horizon.lerp(new THREE.Color('#efd09c'),.16)
  const overcastTop = heavyRain ? '#9eb7c1' : rain ? '#b1c9cc' : cloudy ? '#cad9d8' : '#d2e1d8'
  const top = new THREE.Color(night ? '#1c3451' : sunset ? '#927ca6' : overcast ? overcastTop : dust ? '#d9ad78' : morning ? '#a5d2e8' : noon ? '#58a9dc' : '#79b7d8')
  // Lift the low morning sun so the default light reads as morning, not dusk.
  const direction = new THREE.Vector3(morning ? -100 : 100, night ? 65 : sunset ? 42 : morning ? 100 : noon ? 230 : 155, -170).normalize()
  const ridgePhase=Array.from(stage.id).reduce((sum,c)=>sum+c.charCodeAt(0),0)*.17
  const pixels=new Uint8Array(128*128*4)
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){const u=x/128,v=y/128,n=noise(u*4,v*4,4)*.6+noise(u*12,v*12,12)*.28+noise(u*32,v*32,32)*.12,c=n*255;pixels.set([c,c,c,255],(y*128+x)*4)}
  const clouds=new THREE.DataTexture(pixels,128,128);clouds.wrapS=clouds.wrapT=THREE.RepeatWrapping;clouds.magFilter=THREE.LinearFilter;clouds.minFilter=THREE.LinearFilter;clouds.needsUpdate=true
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { ridgePhase:{value:ridgePhase}, ridgeColor:{value:new THREE.Color(stage.rock).lerp(horizon,night?.85:.63)},ridgeHeight:{value:stage.biome==='alpine'||stage.biome==='night'?.13:stage.biome==='desert'?.075:.055},cloudMap:{value:clouds},cloudCover:{value:heavyRain?.2:rain?.26:cloudy?.32:mist?.34:.49},cloudLight:{value:night?.16:sunset?.82:heavyRain?.78:rain?.85:cloudy?.94:mist?.9:.99},horizon: { value: horizon }, zenith: { value: top }, sunDirection: { value: direction }, sunColor: { value: new THREE.Color(night ? '#b9d0f5' : sunset ? '#ffc18a' : morning ? '#fff0cf' : '#fff8e8') }, sunStrength: { value: heavyRain ? .12 : rain ? .17 : cloudy ? .3 : mist ? .2 : night ? .6 : .95 } },
    vertexShader: 'varying vec3 vDirection; void main(){vDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDirection; uniform vec3 ridgeColor; uniform float ridgeHeight; uniform float ridgePhase; uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sunDirection; uniform vec3 sunColor; uniform float sunStrength; uniform sampler2D cloudMap; uniform float cloudCover; uniform float cloudLight;
      void main(){vec3 d=normalize(vDirection); float h=smoothstep(-.05,.8,d.y); vec3 c=mix(horizon,zenith,h);
      vec2 uv=d.xz/max(.16,d.y+.22)*.15; float cloud=smoothstep(cloudCover,cloudCover+.22,texture2D(cloudMap,uv).r)*smoothstep(0.,.12,d.y);
      float towardSun=max(0.,dot(d,sunDirection));
      vec3 cloudShade=mix(zenith,horizon,.68);
      vec3 cloudTint=mix(cloudShade,mix(horizon,vec3(cloudLight),.72),.42+.46*towardSun);
      c=mix(c,cloudTint,cloud*.84);
      c+=sunColor*sunStrength*.11*towardSun*towardSun*(1.-h)*(1.-cloud);
      // Two original, continuous horizon silhouettes. Rendered inside the sky,
      // beyond playable terrain, with no extra geometry or collision changes.
      float az=atan(d.z,d.x)+ridgePhase;
      float farRidge=ridgeHeight*(.66+.22*sin(az*5.+.7)+.14*sin(az*11.)+.065*sin(az*19.+.4));
      float nearRidge=ridgeHeight*(.32+.17*sin(az*7.+2.)+.09*sin(az*13.));
      c=mix(c,mix(ridgeColor,horizon,.55),1.-smoothstep(farRidge-.003,farRidge+.003,d.y));
      c=mix(c,ridgeColor,1.-smoothstep(nearRidge-.002,nearRidge+.002,d.y));
      float a=dot(d,sunDirection); float rim=cloud*(1.-cloud)*smoothstep(.35,1.,a); c+=sunColor*rim*.25*sunStrength; c+=sunColor*(smoothstep(.9995,.99985,a)+pow(max(a,0.),120.)*.18)*sunStrength;
      gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`.replace('; #include', ';\n#include'),
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480,24,12),material)
  material.addEventListener('dispose',()=>clouds.dispose())
  sky.renderOrder=-10; sky.frustumCulled=false
  return {
    sky, direction,
    fogNear: mist ? 26 : dust ? 42 : heavyRain ? 38 : rain ? 60 : cloudy ? 88 : night ? 72 : 105,
    fogFar: mist ? 210 : dust ? 275 : heavyRain ? 215 : rain ? 300 : cloudy ? 410 : night ? 350 : 500,
    ambient: night ? .72 : overcast ? (cloudy || mist ? 1.2 : 1.14) : 1.12,
    sunIntensity: night ? .58 : heavyRain ? .62 : rain ? .78 : cloudy ? 1.08 : mist ? .88 : sunset ? 1.72 : morning ? 2.08 : noon ? 2.28 : 2.16,
    sunColor: night ? '#a9c5f1' : sunset ? '#ffc080' : morning ? '#fff0cf' : noon ? '#fff8e5' : '#fff8e9',
  }
}
