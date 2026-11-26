// Isolated local-browser smoke test; never reads or modifies the player's browser profile/save.
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const WebSocket=require('ws');
const assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
 const destination=path.resolve(process.argv[2]||'graphics-checks');await fs.mkdir(destination,{recursive:true});
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'odyssey-graphics-'));
 const chrome=spawn(process.env.ODYSSEY_BROWSER_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--enable-logging=stderr','--no-first-run','--no-default-browser-check',`--user-data-dir=${profile}`,'--window-size=1280,720','about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 let ws;
 try{
  const endpoint=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('Chrome startup timeout: '+output)),20000);chrome.stderr.on('data',chunk=>{output+=chunk;const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1])}});chrome.on('error',reject);chrome.on('exit',code=>{clearTimeout(timer);reject(Error('Chrome exited '+code+': '+output))})});
  ws=new WebSocket(endpoint);await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject)});
  let sequence=0;const pending=new Map(),errors=[];
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.id){const job=pending.get(m.id);if(job){clearTimeout(job.timer);pending.delete(m.id);m.error?job.reject(Error(JSON.stringify(m.error))):job.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown')errors.push(JSON.stringify(m.params.exceptionDetails));else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value||a.description).join(' '));else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry.text)});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject,timer:setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},30000)});ws.send(JSON.stringify({id,method,params,sessionId}))});
  const target=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
  const command=(method,params={})=>send(method,params,sessionId);
  const evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+': '+r.exceptionDetails.exception?.description);return r.result.value};
  await command('Runtime.enable');await command('Log.enable');await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  const waitFor=async(expression,label)=>{for(let i=0;i<80;i++){if(await evaluate(expression))return;await delay(250)}throw Error('Timed out waiting for '+label)};
  const click=async selector=>{await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`,selector);await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)};
  const button=async text=>{await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button: '+${JSON.stringify(text)});b.click()})()`)};
  const photo=async name=>{await delay(800);const r=await command('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(destination,name+'.png'),Buffer.from(r.data,'base64'))};
  const key=async(code,key,type)=>command('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0)});
  const fixture=async(stage,camera='close',weather='clear',timeOfDay='noon',quality='high')=>{
   await command('Page.navigate',{url:'http://127.0.0.1:3010/'});await waitFor("document.querySelector('.main-menu')||document.querySelector('.odyssey-opening')",'menu');
   const save={activeStageId:stage,selectedVehicleId:'falcon-rs4',unlockedVehicles:['falcon-rs4'],settings:{quality,weather,timeOfDay,camera,muted:true},campaign:{started:true,introStep:5,completed:['story-leaving'],currentStageId:stage}};
   await evaluate(`localStorage.setItem('odyssey-rally-v1',${JSON.stringify(JSON.stringify(save))})`);await command('Page.reload');
   await waitFor("document.querySelector('.main-menu')||document.querySelector('.odyssey-opening')",'opening');
   if(await evaluate("!!document.querySelector('.odyssey-opening button')"))await click('.odyssey-opening button');
   await waitFor("!!document.querySelector('.main-menu')",'menu');
  };
  await fixture('alpine-pass');await button('GARAGE');await waitFor("!!document.querySelector('.showroom-layout canvas')",'garage canvas');await delay(1500);await photo('odyssey-graphics-garage');await click('[aria-label="Close panel"]');
  await click('.stage-card');await waitFor("!!document.querySelector('.race-canvas canvas')",'alpine race');await delay(1500);
  await key('KeyW','w','keyDown');await delay(5000);await key('KeyW','w','keyUp');await photo('odyssey-graphics-chase');
  await key('KeyP','p','keyDown');await key('KeyP','p','keyUp');await waitFor("!!document.querySelector('.photo-mode')",'photo mode');await button('TAKE PHOTO');await waitFor("!!document.querySelector('.photo-preview img')",'real photo');
  assert(await evaluate("document.querySelector('.photo-preview img').naturalWidth>500"),'Nonempty photo readback');
  // Persist the real canvas photo independently of the browser's UI screenshot.
  const capture=await evaluate("fetch(document.querySelector('.photo-preview img').src).then(r=>r.blob()).then(b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)}))");
  await fs.writeFile(path.join(destination,'odyssey-graphics-final.png'),Buffer.from(capture.split(',')[1],'base64'));
  await fixture('alpine-pass','cockpit');await click('.stage-card');await waitFor("!!document.querySelector('.race-canvas canvas')",'cockpit');await delay(1800);await photo('odyssey-graphics-cockpit');
  await fixture('morrow-mire','close','rain','night','medium');await click('.stage-card');await waitFor("!!document.querySelector('.race-canvas canvas')",'rain/night');await delay(1800);await photo('odyssey-graphics-rain-night');
  await fixture('redwater','close','dust','sunset','low');await click('.stage-card');await waitFor("!!document.querySelector('.race-canvas canvas')",'low desert');await delay(1800);await photo('odyssey-graphics-desert');
  const failures=errors.filter(e=>!e.includes('favicon.ico'));
  await fs.writeFile(path.join(destination,'browser-graphics-results.json'),JSON.stringify({passed:!failures.length,errors:failures,scenes:['garage','alpine chase','photo readback','opaque cockpit','rain/night medium','desert/sunset low']},null,2));
  assert.equal(failures.length,0,failures.join('\n'));
  console.log('PASS: production WebGL garage, chase, cockpit, photo capture, rain/night and desert; three presets; no console/shader/runtime errors.');
  await send('Browser.close');
 }finally{if(ws)ws.close();chrome.kill()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
