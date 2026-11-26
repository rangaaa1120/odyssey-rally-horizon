// Called only by the isolated Electron test. The finish fixture starts immediately before the final gate.
module.exports = async function reviewInterface({win,js,wait,button,click,shot,delay}) {
  const close=()=>click('[aria-label="Close panel"]')
  const review=async(name)=>{
    for(const [label,width,height] of [['desktop',1280,720],['landscape',844,390]]){
      win.setContentSize(width,height)
      await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:label==='landscape'})
      await win.webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled',{enabled:label==='landscape',maxTouchPoints:5})
      await shot(label+'-'+name)
      const overflow=await js("document.documentElement.scrollWidth>innerWidth+2")
      if(overflow)throw Error(name+' overflows '+width+' horizontally')
    }
  }
  const url=win.webContents.getURL()
  const initial=await js("localStorage.getItem('odyssey-rally-v1')")
  const reopen=async()=>{await win.loadURL(url);await wait("!!document.querySelector('.odyssey-opening,.main-menu')",'opening');if(await js("!!document.querySelector('.odyssey-opening')"))await button('SKIP INTRO');await wait("!!document.querySelector('.service-nav')",'main menu')}
  win.webContents.debugger.attach('1.3')
  try {
    // Capture the exported first paint before hydration on a slow device.
    await win.webContents.debugger.sendCommand('Emulation.setScriptExecutionDisabled',{value:true})
    try {
      await win.loadURL(url)
      for(const [name,w,h] of [['desktop',1280,720],['landscape',844,390]]){
        win.setContentSize(w,h);await shot(name+'-loading')
      }
    } finally {await win.webContents.debugger.sendCommand('Emulation.setScriptExecutionDisabled',{value:false})}
    await win.loadURL(url);await wait("!!document.querySelector('.opening-2,.opening-3')",'title reveal');await review('opening');await wait("!!document.querySelector('.service-nav')",'menu arrival')
    await wait("!!document.querySelector('.paddock-scene canvas')",'live menu renderer');await delay(400);await review('menu')
    for(const [name,label] of [['campaign','STAGES'],['quick-rally','QUICK RALLY'],['garage','GARAGE'],['credits','CREDITS']]){
      await button(label);await wait("!!document.querySelector('dialog[open]')",label);if(name==='garage'){await wait("!!document.querySelector('.showroom-preview canvas')",'showroom renderer');await delay(400)}await review(name);await close()
    }
    await button('SETTINGS')
    for(const section of ['Controls','Graphics','Audio','Gameplay']){await button(section);if(section==='Graphics'){const select='select[aria-label="Graphics quality"]';for(const preset of ['low','medium','ultra','high']){await js(`{const el=document.querySelector(${JSON.stringify(select)});el.value=${JSON.stringify(preset)};el.dispatchEvent(new Event('change',{bubbles:true}))}`);await wait(`JSON.parse(localStorage.getItem('odyssey-rally-v1')).settings.quality===${JSON.stringify(preset)}`,preset+' setting')}}await review('settings-'+section.toLowerCase())}
    await close();await click('[aria-label="Driving controls"]');await review('controls');await close()
    await button('MULTIPLAYER');await wait("!!document.querySelector('.lan-panel .vehicle-preview canvas')",'LAN showroom');await delay(350);await review('lan');await button('BACK TO MENU')
    await button('NEW GAME / ODYSSEY');await review('story');await button('Skip to the car');await click('.story-actions .solid-button')
    await review('briefing');await button('BACK TO MENU')
    await button('New game / Odyssey');await review('confirmation');await button('Cancel')
    await button('FREE ROAM');await wait("!!document.querySelector('.world-minimap')",'world');await review('free-roam')
    await button('WORLD MAP · M');await click('.region-index button:last-child');await review('world-map');await button('BACK TO THE OPEN ROAD')
    await click('[aria-label="Pause race"]');await review('pause');await button('PHOTO MODE');await wait("!!document.querySelector('.photo-top')",'photo');await review('photo')
    await click('.photo-top button:last-child')
    if(!await js("!!document.querySelector('dialog[open]')"))await click('[aria-label="Pause race"]')
    await button('BACK TO MAIN MENU')
    // Restore a fresh quick-rally selection in this temporary profile.
    await js("localStorage.removeItem('odyssey-rally-v1')");await reopen();await click('.stage-card')
    await wait("!!document.querySelector('.race-canvas canvas')",'quick rally');await review('starting-grid')
    await js(`(()=>{const host=document.querySelector('.race-canvas');let fiber=host[Object.keys(host).find(k=>k.startsWith('__reactFiber'))];while(fiber){for(let h=fiber.memoizedState;h;h=h.next){const e=h.memoizedState?.current;if(!e?.state||!e.stage?.knots||typeof e.setInput!=='function')continue;const stage=e.stage,d=stage.gates.at(-1),k=stage.knots.at(-1);e.checkpoint=stage.gates.length-1;e.launchTime=7;e.time=80;e.setPaused(false);Object.assign(e.state,{x:k[1],y:k[2],z:-d+.3,speed:14,vx:0,vz:-14,heading:0,engineState:'running'});return}fiber=fiber.return}throw Error('Missing finish fixture rig')})()`)
    await wait("!!document.querySelector('.result-time')",'fixture finish');await review('results')
    require('tsx/cjs');const completed=require('../lib/rally/campaign-data.ts').CAMPAIGN_STAGES.map(s=>s.id)
    await js(`{const save=JSON.parse(localStorage.getItem('odyssey-rally-v1'));save.campaign={...save.campaign,started:true,introStep:5,completed:${JSON.stringify(completed)},endingSeen:false};localStorage.setItem('odyssey-rally-v1',JSON.stringify(save))}`)
    await reopen();await button('CONTINUE');await wait("!!document.querySelector('.story-copy')",'campaign ending');await review('ending')
  } finally {
    await win.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride')
    await win.webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled',{enabled:false})
    win.webContents.debugger.detach();win.setContentSize(1280,720)
    await js(initial===null?"localStorage.removeItem('odyssey-rally-v1')":"localStorage.setItem('odyssey-rally-v1',"+JSON.stringify(initial)+")");await reopen()
  }
}
