// Production-export integration test in a new temporary Electron profile, never the player's save.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),assert=require('node:assert/strict')
const project=path.resolve(__dirname,'..'),root=process.env.ODYSSEY_TEST_EXPORT || path.join(project,'dist-windows-content','resources','app','out'),report=process.env.ODYSSEY_TEST_REPORT || path.join(project,'content-checks')
fs.mkdirSync(report,{recursive:true})
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'odyssey-export-check-')))
app.commandLine.appendSwitch('disable-background-timer-throttling');app.commandLine.appendSwitch('disable-renderer-backgrounding')
const delay=ms=>new Promise(r=>setTimeout(r,ms)),errors=[],missing=[];let server,win
const timeout=setTimeout(()=>{console.error('Production UI timeout');app.exit(2)},(process.env.ODYSSEY_TEST_ROSTER||process.env.ODYSSEY_UI_REVIEW)?900000:120000)
app.whenReady().then(async()=>{
 try{
  server=http.createServer((req,res)=>{
   const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){missing.push(name);res.writeHead(404);res.end();return}
   const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.wav':'audio/wav'}
   res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
  });await new Promise(r=>server.listen(0,'127.0.0.1',r))
  win=new BrowserWindow({show:false,width:1280,height:720,webPreferences:{offscreen:true,backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}})
  win.webContents.on('console-message',(_event,level,message)=>{if(level===3)errors.push(message)})
  const js=expression=>win.webContents.executeJavaScript(expression)
  const wait=async(expression,label)=>{for(let i=0;i<80;i++){if(await js(expression))return;await delay(200)}throw Error('Timed out: '+label)}
  const click=selector=>js(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b)throw Error('Missing selector');b.click()})()`)
  const button=text=>js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click()})()`)
  const shot=async name=>{await delay(300);fs.writeFileSync(path.join(report,name+'.png'),(await win.webContents.capturePage()).toPNG())}
  await win.loadURL(`http://127.0.0.1:${server.address().port}/`)
  await wait("document.querySelector('.odyssey-opening')||document.querySelector('.main-menu')",'opening')
  if(await js("!!document.querySelector('.odyssey-opening')"))await button('SKIP INTRO')
  await wait("!!document.querySelector('.main-menu canvas')",'production menu');await shot('production-menu')

  for(const [label,selector] of [['STAGES','.campaign-stage-list'],['QUICK RALLY','.stage-grid'],['SETTINGS','#touch-size'],['CREDITS','.credits-block']]){
    await button(label);await wait(`!!document.querySelector(${JSON.stringify(selector)})`,label);await click('[aria-label="Close panel"]')
  }
  await button('MULTIPLAYER');await wait("!!document.querySelector('.lan-panel')",'LAN menu');await button('BACK TO MENU')
  if(process.env.ODYSSEY_UI_REVIEW)await require('./review-interface.cjs')({win,js,wait,button,click,shot,delay})
  const rosterResults=[]
  if(process.env.ODYSSEY_TEST_ROSTER){
    const ids=['spec-01','swift-02','rover-03','apex-04','falcon-rs4','vortex-xr','strada-hf','auron-qr','raven-911r','kairo-gt','titan-grx','raptor-gt','atlas-x4','terra-4x','ridgeback-x','overland-80']
    const polyfork=new Set(['swift-02','apex-04','terra-4x','strada-hf','auron-qr','kairo-gt','overland-80','ridgeback-x','vortex-xr','titan-grx'])
    await js(`{let save=JSON.parse(localStorage.getItem('odyssey-rally-v1'))||{};save.unlockedVehicles=${JSON.stringify(ids)};save.settings={...save.settings,quality:'low',muted:true};localStorage.setItem('odyssey-rally-v1',JSON.stringify(save))}`)
    // Observe the scene actually drawn on each canvas through Three's own inspector hook.
    await win.loadURL(win.webContents.getURL())
    await wait("document.querySelector('.odyssey-opening,.main-menu')",'relaunch')
    if(await js("!!document.querySelector('.odyssey-opening')"))await button('SKIP INTRO')
    await js(`window.__raceScenes=new WeakMap();window.__THREE_DEVTOOLS__=new EventTarget();window.__THREE_DEVTOOLS__.addEventListener('observe',({detail:r})=>{if(!r.domElement||!r.render)return;const render=r.render;r.render=function(scene,...args){window.__raceScenes.set(r.domElement,scene);return render.call(this,scene,...args)}})`)
    const checkBody=async(selector,id)=>{
      const expression=`(()=>{const scene=window.__raceScenes.get(document.querySelector(${JSON.stringify(selector)}));if(!scene)return false;const a=scene.getObjectByName('active-polyfork-visual:'+ ${JSON.stringify(id)}),f=scene.getObjectByName('procedural-fallback:'+ ${JSON.stringify(id)});return !!a&&!!f&&a.visible===${polyfork.has(id)}&&f.visible===${!polyfork.has(id)}&&a.children.length===${Number(polyfork.has(id))}})()`
      await wait(expression,selector+' selected body '+id)
    }
    for(const id of ids){
      await button('GARAGE');await wait("!!document.querySelector('.roster-strip button')",'roster')
      const buttons=await js("document.querySelectorAll('.roster-strip button').length");assert.equal(buttons,16)
      // The garage orders its buttons from the vehicle catalog. Look up the ID on the rendered preview to confirm it.
      await click('.roster-strip button:nth-child('+(ids.indexOf(id)+1)+')')
      await checkBody('.showroom-preview canvas',id)
      await js("document.querySelector('.showroom-preview').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))")
      await shot('garage-'+id)
      if(await js("!document.querySelector('.vehicle-information .solid-button').disabled"))await button('SELECT VEHICLE')
      await wait("document.querySelector('.vehicle-information .solid-button')?.textContent==='SELECTED FOR RALLY'",'vehicle selection')
      await click('[aria-label="Close panel"]');await button('FREE ROAM')
      await checkBody('.race-canvas canvas',id)
      const wheels=`(()=>{const car=window.__raceScenes.get(document.querySelector('.race-canvas canvas')).getObjectByName('active-polyfork-visual:'+ ${JSON.stringify(id)}).parent.parent,spinners=[];car.traverse(o=>{if(o.userData.wheelSide)spinners.push(o)});return spinners.map(s=>({spin:s.rotation.x,steer:s.parent.rotation.y,authored:s.children.filter(c=>c.name==='authored-wheel'&&c.visible).length}))})()`
      const before=await js(wheels)
      assert.equal(before.length,4)
      assert(before.every(w=>w.authored===Number(polyfork.has(id))))
      await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'w',code:'KeyW'}))")
      try{await wait("Number(document.querySelector('.speedometer strong')?.textContent)>2",'driving '+id)}
      finally{await js("window.dispatchEvent(new KeyboardEvent('keyup',{key:'w',code:'KeyW'}))")}
      await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'a',code:'KeyA'}))")
      try{await wait(`(${wheels}).some(w=>Math.abs(w.steer)>.01)`,'visual steering '+id)}
      finally{await js("window.dispatchEvent(new KeyboardEvent('keyup',{key:'a',code:'KeyA'}))")}
      const after=await js(wheels);assert(after.every((w,i)=>Math.abs(w.spin-before[i].spin)>.001),'Four rotating wheels '+id)
      await shot('driving-'+id);rosterResults.push(id)
      await click('[aria-label="Pause race"]');await button('BACK TO MAIN MENU')
      await wait("!!document.querySelector('.main-menu')",'leave Free Roam')
    }
  }
  await button('GARAGE');await wait("document.querySelector('dialog[open] .showroom-layout canvas')?.checkVisibility()",'visible garage');await delay(1000);await shot('production-garage');await click('[aria-label="Close panel"]')
  await button('FREE ROAM');await wait("!!document.querySelector('.free-roam-screen .race-canvas canvas')",'Free Roam');await delay(1500)
  await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'w',code:'KeyW'}))");await delay(1200);await js("window.dispatchEvent(new KeyboardEvent('keyup',{key:'w',code:'KeyW'}))")
  const speed=await js("Number(document.querySelector('.speedometer strong').textContent)");assert(speed>0,'Real production input accelerates')
  await shot('production-driving');await button('WORLD MAP · M');await wait("!!document.querySelector('.world-map')",'world map');const mapText=await js("document.querySelector('.world-map-toolbar').textContent");assert(mapText.includes('/51'),'Expanded roads available in actual UI');await shot('production-map');await button('BACK TO THE OPEN ROAD')
  win.setContentSize(844,390)
  // A narrow desktop window is not a phone: emulate touch/pointer capabilities too.
  win.webContents.debugger.attach('1.3')
  await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true,screenOrientation:{type:'landscapePrimary',angle:90}})
  await win.webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  await delay(500)
  assert(await js("matchMedia('(pointer:coarse)').matches"),'Phone pointer emulation enabled')
  const touches=await js("[...document.querySelectorAll('.touch-button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label'),x:r.x,y:r.y,w:r.width,h:r.height}})")
  assert(touches.every(b=>b.w>=48&&b.h>=48&&b.x>=0&&b.y>=0&&b.x+b.w<=844&&b.y+b.h<=390),'Landscape touch controls fit: '+JSON.stringify(touches))
  const buttons = Object.fromEntries(touches.map(b => [b.label,b]))
  const point = (label,id) => ({id,x:Math.round(buttons[label].x+buttons[label].w/2),y:Math.round(buttons[label].y+buttons[label].h/2)})
  const send = (type,touchPoints) => win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type,touchPoints})
  const pressed = async (...expected) => assert.deepEqual(await js("[...document.querySelectorAll('.touch-button[data-pressed]')].map(b=>b.ariaLabel).sort()"),expected.sort())
  for (const pedal of ['Accelerate','Brake or reverse','Handbrake']) {
    for(const side of ['Steer left','Steer right']){
      const a=point(pedal,1), b=point(side,2)
      await send('touchStart',[a]);await send('touchStart',[a,b]);await pressed(pedal,side)
      await send('touchEnd',[a]);await pressed(side);await send('touchEnd',[]);await pressed()
    }
  }
  const gas=point('Accelerate',1),left=point('Steer left',2),right=point('Steer right',2),hand=point('Handbrake',3)
  await send('touchStart',[gas]);await send('touchStart',[gas,left]);await send('touchMove',[gas,right]);await pressed('Accelerate','Steer right')
  await send('touchStart',[gas,right,hand]);await pressed('Accelerate','Steer right','Handbrake')
  await send('touchCancel',[]);await pressed()
  await send('touchStart',[gas]);await send('touchStart',[gas,left]);await send('touchEnd',[left]);await pressed('Accelerate')
  await js("window.dispatchEvent(new Event('orientationchange'))");await pressed();await send('touchEnd',[])
  console.log('PASS simultaneous pedals, steering slide, independent releases, cancellation and orientation cleanup')
  await shot('production-landscape');await click('[aria-label="Pause race"]');await button('BACK TO MAIN MENU');await wait("!!document.querySelector('.main-menu')",'back to menu')
  await click('.stage-card');await wait("!!document.querySelector('.race-canvas canvas')",'quick stage');await delay(700);await shot('production-stage')
  const save=await js("JSON.parse(localStorage.getItem('odyssey-rally-v1'))");assert(save.exploration&&save.exploration.roads.length,'Free Roam progress saved')
  const result={rosterResults,passed:errors.length===0&&missing.length===0,errors,missing,speed,controls:touches,checks:['production menu','garage preview','Free Roam driving','51-road map','landscape touch bounds','return to menu','quick stage','exploration save'],limitations:'Isolated desktop Chromium/WebGL; not Android device or every individual stage finish.'}
  fs.writeFileSync(path.join(report,'production-results.json'),JSON.stringify(result,null,2));assert(result.passed,JSON.stringify({errors,missing}));clearTimeout(timeout);server.close();win.destroy();app.exit(0)
 }catch(error){fs.writeFileSync(path.join(report,'production-error.txt'),String(error)+'\n'+JSON.stringify({errors,missing}));clearTimeout(timeout);if(server)server.close();app.exit(1)}
})
