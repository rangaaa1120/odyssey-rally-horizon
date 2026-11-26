// Run with the existing Electron runtime, in a fresh temporary profile and hidden window.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os')
const root=path.resolve(__dirname,'..'),report=path.join(root,'content-checks'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'odyssey-content-'))
app.setPath('userData',profile);app.commandLine.appendSwitch('disable-background-timer-throttling');app.commandLine.appendSwitch('disable-renderer-backgrounding')
fs.mkdirSync(report,{recursive:true});let server,window;const errors=[]
const timeout=setTimeout(()=>{console.error('Content renderer timed out');app.exit(2)},180000)
app.whenReady().then(async()=>{
 try{
  server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://localhost'),name=url.pathname
   if(name==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body style="margin:0"><div id="stage" style="width:960px;height:600px"></div><script src="/fixture.js"></script></body></html>');return}
   if(name.startsWith('/capture/')&&req.method==='POST'){
    const basename=name.slice(9);if(!/^[a-z0-9-]+\.png$/.test(basename)){res.writeHead(400);res.end();return}const chunks=[];let bytes=0;req.on('data',b=>{bytes+=b.length;if(bytes>10000000)req.destroy();else chunks.push(b)});req.on('end',()=>{fs.writeFileSync(path.join(report,basename),Buffer.concat(chunks));res.end('saved')});return
   }
   const publicDir=path.join(root,'public'),file=name==='/fixture.js'?path.join(root,'scripts','.checks','content-render.js'):path.resolve(publicDir,'.'+decodeURIComponent(name))
   if(name!=='/fixture.js'&&!file.startsWith(publicDir+path.sep)){res.writeHead(403);res.end();return}
   if(!fs.existsSync(file)){errors.push('Missing asset '+name);res.writeHead(404);res.end();return}
   res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.webp')?'image/webp':name.endsWith('.wav')?'audio/wav':name.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res)
  });await new Promise(r=>server.listen(0,'127.0.0.1',r))
  window=new BrowserWindow({show:false,width:960,height:600,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}})
  window.webContents.on('console-message',(_event,level,message)=>{if(level===3)errors.push(message)})
  window.webContents.on('render-process-gone',(_event,detail)=>errors.push('Renderer gone '+detail.reason))
  await window.loadURL(`http://127.0.0.1:${server.address().port}/`)
  const result=await window.webContents.executeJavaScript('window.contentCheck()')
  fs.writeFileSync(path.join(report,'render-results.json'),JSON.stringify({...result,errors,passed:errors.length===0},null,2));console.log(JSON.stringify({...result,loaded:result.loaded.length,errors},null,2));if(errors.length)throw Error('Renderer console errors')
  console.log('PASS: real WebGL models, chase/cockpit movement, three presets, rain/dust, browser image/audio decode.')
  clearTimeout(timeout);server.close();window.destroy();app.exit(0)
 }catch(e){console.error(e);fs.writeFileSync(path.join(report,'render-error.txt'),String(e)+'\n'+errors.join('\n'));clearTimeout(timeout);if(server)server.close();app.exit(1)}
})
