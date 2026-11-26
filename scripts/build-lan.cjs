const {build}=require('esbuild');
const fs=require('node:fs');
build({entryPoints:['scripts/lan-server.ts'],bundle:true,platform:'node',target:'node20',outfile:'lan-server/server.cjs',external:['ws'],logLevel:'info'}).then(()=>{
  fs.mkdirSync('lan-server/node_modules/ws',{recursive:true});
  fs.cpSync('node_modules/ws','lan-server/node_modules/ws',{recursive:true});
  fs.copyFileSync('LAN-PLAY.md','lan-server/README.md');
}).catch(()=>{process.exitCode=1});
