// Production-export integration test in a new temporary Electron profile, never the player's save.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),assert=require('node:assert/strict')
const project=path.resolve(__dirname,'..'),root=process.env.ODYSSEY_TEST_EXPORT || path.join(project,'dist-windows-content','resources','app','out'),report=process.env.ODYSSEY_TEST_REPORT || path.join(project,'content-checks')
fs.mkdirSync(report,{recursive:true})
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'odyssey-export-check-')))
app.commandLine.appendSwitch('disable-background-timer-throttling');app.commandLine.appendSwitch('disable-renderer-backgrounding')
const delay=ms=>new Promise(r=>setTimeout(r,ms)),errors=[],missing=[];let server,win
const timeout=setTimeout(()=>{console.error('Production UI timeout');app.exit(2)},120000)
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
  const result={passed:errors.length===0&&missing.length===0,errors,missing,speed,controls:touches,checks:['production menu','garage preview','Free Roam driving','51-road map','landscape touch bounds','return to menu','quick stage','exploration save'],limitations:'Isolated desktop Chromium/WebGL; not Android device or every individual stage finish.'}
  fs.writeFileSync(path.join(report,'production-results.json'),JSON.stringify(result,null,2));assert(result.passed,JSON.stringify({errors,missing}));clearTimeout(timeout);server.close();win.destroy();app.exit(0)
 }catch(error){fs.writeFileSync(path.join(report,'production-error.txt'),String(error)+'\n'+JSON.stringify({errors,missing}));clearTimeout(timeout);if(server)server.close();app.exit(1)}
})
