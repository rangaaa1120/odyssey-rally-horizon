import type { Appearance } from '../vehicle-options'
import type { RallySettings } from '../save'
export const LAN_VERSION=1
export const LAN_PORT=37848
export type LanConfig={stageId:string;weather:RallySettings['weather'];timeOfDay:RallySettings['timeOfDay'];ai:boolean;difficulty:'easy'|'normal'|'hard'}
// Pose tuple: x,y,z,heading,pitch,roll,speed,steering,brake. Compact, 20 Hz maximum.
export type Pose=[number,number,number,number,number,number,number,number,number]
export type LanPlayer={id:string;name:string;vehicleId:string;appearance:Appearance;ready:boolean;loaded:boolean;connected:boolean;bot:boolean;dnf:boolean;checkpoint:number;distance:number;splits:number[];finish:number|null;pose:Pose|null;stamp:number}
export type LanRoom={phase:'lobby'|'loading'|'race'|'results';raceId:number;hostId:string;config:LanConfig;startAt:number;serverNow:number;addresses:string[];port:number;players:LanPlayer[]}
export function lanAddress(address:string,port:number){
  const host=address.trim()
  const parts=host.split('.').map(Number)
  const ipv4=/^\d{1,3}(\.\d{1,3}){3}$/.test(host)&&parts.every(n=>n>=0&&n<=255)
  const local=ipv4&&(parts[0]===10||parts[0]===127||(parts[0]===192&&parts[1]===168)||(parts[0]===172&&parts[1]>=16&&parts[1]<=31))
  if((host!=='localhost'&&!local)||!Number.isInteger(port)||port<1024||port>65535)throw new Error('Enter a private LAN IPv4 address and port 1024–65535.')
  return `ws://${host}:${port}/rally`
}
