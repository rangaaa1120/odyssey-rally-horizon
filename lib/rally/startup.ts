export function launchPhase(t:number){
  return t===0?'ENGINE OFF':t<.35?'IGNITION':t<1.1?'CRANK':t<1.35?'CATCH':t<1.8?'FLARE':t<2.3?'IDLE':t<3.3?'3':t<4.3?'2':t<5.3?'1':t<6.1?'GO':''
}
export function launchRPM(t:number){return t===0?0:t<.35?0:t<1.1?220:t<1.35?950+(t-1.1)*4000:t<1.8?2200-(t-1.35)*2400:900}
