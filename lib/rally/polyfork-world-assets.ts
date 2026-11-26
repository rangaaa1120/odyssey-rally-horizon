import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

export type WorldAssetId='alpine-chalet-47d59e'|'adobe-colonial-farmhouse-cf13d8'|'young-pine-0d7695'|'wooden-fence-section-5f04b7'|'spectator-d086fe'|'maple-tree-65fa12'|'tall-pine-tree-ab4108'|'log-cabin-4fac3b'|'round-bush-cd2ac0'|'fallen-log-1685fb'|'medium-rock-e08405'|'tamarisk-bush-ba4337'|'trail-signpost-bd29a7'|'street-sign-post-c621b4'|'creosote-bush-5b17d5'
const files:Record<WorldAssetId,string>={
 'alpine-chalet-47d59e':'alpine-chalet-47d59e','adobe-colonial-farmhouse-cf13d8':'adobe-colonial-farmhouse-cf13d8',
 'young-pine-0d7695':'young-pine-0d7695','wooden-fence-section-5f04b7':'wooden-fence-section-5f04b7','spectator-d086fe':'spectator-d086fe',
 'maple-tree-65fa12':'maple-tree-65fa12','tall-pine-tree-ab4108':'tall-pine-tree-ab4108','log-cabin-4fac3b':'log-cabin-4fac3b',
 'round-bush-cd2ac0':'round-bush-cd2ac0','fallen-log-1685fb':'fallen-log-1685fb','medium-rock-e08405':'medium-rock-e08405',
 'tamarisk-bush-ba4337':'tamarisk-bush-ba4337','trail-signpost-bd29a7':'trail-signpost-bd29a7','street-sign-post-c621b4':'street-sign-post-c621b4','creosote-bush-5b17d5':'creosote-bush-5b17d5',
}
const loader=new GLTFLoader(),cache=new Map<WorldAssetId,Promise<THREE.Group>>()
function load(id:WorldAssetId){let p=cache.get(id);if(!p){p=loader.loadAsync(`/environment/polyfork/${files[id]}.glb`).then(g=>g.scene);cache.set(id,p)}return p}
function cloneMaterial(material:THREE.Material,textures:Map<THREE.Texture,THREE.Texture>){const copy=material.clone() as THREE.Material&Record<string,unknown>;for(const key of Object.keys(copy)){const value=copy[key];if(value instanceof THREE.Texture){let texture=textures.get(value);if(!texture){texture=value.clone();textures.set(value,texture)}copy[key]=texture}}return copy}
/** Async static landmarks; deterministic points live in the existing world chunk/LOD. */
export function addPolyforkWorldAsset(parent:THREE.Group,id:WorldAssetId,position:THREE.Vector3,scale:number,heading=0){
 if(typeof window==='undefined')return
 const anchor=new THREE.Group();anchor.position.copy(position);anchor.rotation.y=heading;anchor.scale.setScalar(scale);parent.add(anchor)
 load(id).then(source=>{if(!anchor.parent)return;const model=source.clone(true),textures=new Map<THREE.Texture,THREE.Texture>();model.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>cloneMaterial(m,textures)):cloneMaterial(o.material,textures);o.castShadow=true;o.receiveShadow=true}});model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model);model.position.y=-bounds.min.y;anchor.add(model)}).catch(error=>console.warn(`[ODYSSEY] World asset ${id} unavailable`,error))
}
export const POLYFORK_WORLD_ASSETS=Object.freeze({...files})
