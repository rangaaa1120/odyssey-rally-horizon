import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
const root='asset-sources/vehicles/quaternius/Realistic Car Pack - Nov 2018/OBJ';
for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.obj'))){
 const object=new OBJLoader().parse(fs.readFileSync(path.join(root,name),'utf8'));
 console.log(name);
 object.traverse(m=>{if(m.isMesh){const b=new THREE.Box3().setFromObject(m);console.log(m.name,b.min.toArray(),b.max.toArray(),(Array.isArray(m.material)?m.material:[m.material]).map(m=>m.name));}});
}
