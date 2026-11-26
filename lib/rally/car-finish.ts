import * as THREE from 'three'
import {batchRigidMeshes} from './mesh-batch'
import { bodyShell,type Shell } from './body-shells'
import { cleanAppearance, defaultAppearance, type Appearance } from './vehicle-options'
import { buildWheelFace,stockWheelSpokes } from './wheel-model'

// Only materials, wheel inserts and thin markings change. Authored body geometry is untouched.
export function carFinish(id:string,body:THREE.Group,spinners:THREE.Group[],initialPaint:string,initialAppearance?:Appearance,fittedShell?:Shell){
  const p=fittedShell??bodyShell(id),markings=new THREE.Group();markings.name='rally-markings';body.add(markings)
  // Conform existing decals to the imported panels rather than the old shell's
  // approximate planes. This work happens only when appearance changes.
  let panels:THREE.Mesh[]=[]
  const ray=new THREE.Raycaster(),point=new THREE.Vector3(),origin=new THREE.Vector3(),direction=new THREE.Vector3()
  const conform=(mesh:THREE.Mesh,axis:'x'|'y'|'z')=>{
    if(!fittedShell)return
    body.updateMatrixWorld(true);mesh.updateMatrix()
    const inverse=mesh.matrix.clone().invert(),bodyInverse=body.matrixWorld.clone().invert(),pos=mesh.geometry.getAttribute('position')
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrix);const side=axis==='y'?1:Math.sign(point[axis])||1
      origin.copy(point);origin[axis]=side*20;direction.set(0,0,0);direction[axis]=-side;ray.set(origin.applyMatrix4(body.matrixWorld),direction.transformDirection(body.matrixWorld))
      const hit=ray.intersectObjects(panels,false)[0]
      if(hit){point.copy(hit.point).applyMatrix4(bodyInverse);point[axis]+=side*.009;point.applyMatrix4(inverse);pos.setXYZ(i,point.x,point.y,point.z)}
    }
    mesh.geometry.computeVertexNormals()
  }
  const accent=new THREE.MeshStandardMaterial({color:initialPaint,roughness:.36,metalness:.16}),wheelPaint=new THREE.MeshStandardMaterial({color:'#c6c9bd',metalness:.75,roughness:.34})
  accent.userData.paintRole='secondary'
  const discard=(group:THREE.Group)=>{const materials=new Set<THREE.Material>();group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])if(m!==accent&&m!==wheelPaint)materials.add(m)}});materials.forEach(m=>{for(const t of Object.values(m))if(t instanceof THREE.Texture)t.dispose();m.dispose()});group.clear()}
  const keeper=new THREE.Mesh(new THREE.BufferGeometry(),[accent,wheelPaint]);keeper.visible=false;body.add(keeper) // Shared materials stay owned by the car for disposal.
  const inserts=spinners.map(spinner=>{const g=new THREE.Group();g.name='custom-wheel';spinner.add(g);return g})
  let last='',lastStyle=''
  const apply=(value:Appearance)=>{
    const a=cleanAppearance(value,initialPaint),key=JSON.stringify(a);if(last===key)return;last=key
    panels=body.children.filter(o=>o instanceof THREE.Mesh&&!Array.isArray(o.material)&&!o.material.transparent&&o.geometry.getAttribute('position')?.count) as THREE.Mesh[]
    body.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof THREE.MeshStandardMaterial&&m.userData.paintRole)m.color.set(m.userData.paintRole==='secondary'?a.secondary:a.paint)})
    accent.color.set(a.secondary);wheelPaint.color.set(a.wheelColor)
    if(lastStyle!==a.wheelStyle){
      lastStyle=a.wheelStyle
      for(const [i,spinner] of spinners.entries()){
        const group=inserts[i];discard(group)
        buildWheelFace(group,a.wheelStyle,wheelPaint,spinner.userData.wheelSide??(i<2?-1:1),spinner.userData.rimRadius??.28,spinner.userData.wheelHalf??.125,stockWheelSpokes[id]??5)
      }
    }
    discard(markings)
    const doorZ=THREE.MathUtils.clamp((p.roofFront+p.roofRear)/2,-.4,.4)
    if(a.livery==='side')for(const side of [-1,1]){
      const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.94,.075),accent);stripe.position.set(side*(p.side+.014),p.belt-.29,doorZ);stripe.rotation.y=side*Math.PI/2;conform(stripe,'x');markings.add(stripe)
    }
    if(a.livery==='twin'){
      const panel=(x:number,z1:number,y1:number,z2:number,y2:number)=>{
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([x-.07,y1+.009,z1,x+.07,y1+.009,z1,x+.07,y2+.009,z2,x-.07,y2+.009,z2],3));g.setIndex([0,2,1,0,3,2]);g.computeVertexNormals();const m=new THREE.Mesh(g,accent);conform(m,'y');markings.add(m)
      }
      for(const x of [-.2,.2]){
        panel(x,p.nose+.05,p.noseHeight+.041,p.glassFront-.02,p.belt+.032)
        for(let i=0;i<6;i++){
          const a=i/6,b=(i+1)/6
          panel(x,THREE.MathUtils.lerp(p.roofFront,p.roofRear,a),p.roof+.064+Math.sin(a*Math.PI)*.025,THREE.MathUtils.lerp(p.roofFront,p.roofRear,b),p.roof+.064+Math.sin(b*Math.PI)*.025)
        }
      }
    }
    // One tiny, original atlas for team graphics, rally numbers and registration.
    if(typeof document!=='undefined'){
      const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d')
      if(ctx){
        ctx.fillStyle='#eeeade';ctx.fillRect(0,0,256,256)
        ctx.fillStyle='#be432d';ctx.fillRect(0,0,128,24);ctx.fillStyle='#fff3df';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('ODYSSEY RALLY',64,17)
        ctx.fillStyle='#20282b';ctx.font='bold 83px sans-serif';ctx.fillText(String(a.number??27).padStart(2,'0'),64,108)
        ctx.fillStyle='#203940';ctx.fillRect(0,128,256,64);ctx.fillStyle='#e4e8dd';ctx.font='bold 22px sans-serif';ctx.fillText('NORTHLINE',128,155);ctx.fillStyle='#deb76d';ctx.font='bold 13px sans-serif';ctx.fillText('RALLY ENGINEERING',128,177)
        ctx.fillStyle='#284248';ctx.fillRect(0,192,28,64);ctx.fillStyle='#edede1';ctx.font='bold 15px sans-serif';ctx.fillText('OR',14,230)
        ctx.fillStyle='#20272b';ctx.font='bold 26px monospace';ctx.fillText('ODY '+id.replace(/[^a-z0-9]/gi,'').slice(-5).toUpperCase(),141,234)
        const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2
        const material=new THREE.MeshStandardMaterial({map:texture,roughness:.72,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
        const decal=(w:number,h:number,rect:readonly [number,number,number,number],x:number,y:number,z:number,rotation:number)=>{
          const g=new THREE.PlaneGeometry(w,h),uv=g.getAttribute('uv'),[rx,ry,rw,rh]=rect
          for(let i=0;i<uv.count;i++)uv.setXY(i,(rx+uv.getX(i)*rw)/256,1-(ry+(1-uv.getY(i))*rh)/256)
          const mesh=new THREE.Mesh(g,material);mesh.position.set(x,y,z);mesh.rotation.y=rotation;conform(mesh,Math.abs(Math.sin(rotation))>.5?'x':'z');markings.add(mesh)
        }
        for(const side of [-1,1]){
          if(a.number!==null)decal(.32,.32,[0,0,128,128],side*(p.side+.02),p.belt-.19,doorZ,side*Math.PI/2)
          else decal(.38,.095,[0,128,256,64],side*(p.side+.018),p.belt-.12,doorZ,side*Math.PI/2)
        }
        decal(.34,.085,[0,192,256,64],0,p.noseHeight-.22,p.nose-.148,Math.PI)
        decal(.37,.092,[0,192,256,64],0,p.tailHeight-.19,p.tail+.122,0)
      }
    }
    batchRigidMeshes(markings)
  }
  apply(initialAppearance??defaultAppearance(initialPaint))
  return apply
}
