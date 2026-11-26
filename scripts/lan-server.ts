import {startLanServer} from '../lib/rally/lan/server'
const value=(key:string)=>{const index=process.argv.indexOf(key);return index<0?undefined:process.argv[index+1]}
const port=Number(value('--port')??process.env.ODYSSEY_LAN_PORT??37848)
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Port must be 1024–65535')
const server=startLanServer({port,host:value('--bind')??'0.0.0.0',pin:value('--pin')??process.env.ODYSSEY_LAN_PIN})
server.ready.then(p=>{console.log(`ODYSSEY LAN · room code ${server.pin}\nHost / Join from Multiplayer using one of: ${server.addresses.join(', ')||'127.0.0.1'}\nPort ${p} · up to 4 human drivers · trusted Wi-Fi only, no port forwarding.\nKeep this process running. Ctrl+C stops the room.`)}).catch(error=>{console.error('LAN server failed:',error.message);server.close();process.exitCode=1})
process.on('SIGINT',()=>{server.close();process.exit()})
process.on('SIGTERM',()=>{server.close();process.exit()})
