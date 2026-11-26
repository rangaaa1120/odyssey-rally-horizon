import * as THREE from 'three'

// Compact original workshop and companion models; no AI or per-frame allocations.
export function garageScene(scene:THREE.Scene){
  const mats=new Map<string,THREE.MeshStandardMaterial>()
  const backdrop=new THREE.Group();scene.add(backdrop)
  const box=(parent:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,color:string)=>{
    if(!mats.has(color))mats.set(color,new THREE.MeshStandardMaterial({color,roughness:.9}))
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mats.get(color));mesh.position.set(x,y,z);parent.add(mesh);return mesh
  }
  box(scene,0,-.14,0,10,.16,9,'#39433e')
  box(backdrop,0,1.5,3.8,10,3.2,.15,'#58675f')
  for(const x of [-4,0,4])box(backdrop,x,1.5,3.66,.12,3.2,.15,'#283c37')
  box(backdrop,-2.6,.85,3.3,2.2,.12,.7,'#aa926b')
  for(const x of [-3.5,-1.7])box(backdrop,x,.4,3.3,.13,.8,.55,'#283c37')
  box(backdrop,2.8,.5,3.3,1.3,1,.6,'#694c40')
  for(const y of [.2,.5,.8])box(backdrop,2.8,y,2.98,.7,.045,.04,'#c2b894')
  const driver=new THREE.Group();driver.position.set(3.7,0,2.3);scene.add(driver)
  box(driver,0,.95,0,.43,.61,.28,'#5a796c')
  box(driver,0,1.46,0,.26,.3,.26,'#c1a584')
  box(driver,0,1.64,0,.29,.09,.28,'#363b35')
  for(const side of [-1,1]){
    box(driver,side*.13,.33,0,.17,.64,.2,'#2a383c')
    box(driver,side*.13,.045,-.055,.2,.09,.32,'#202926')
    const arm=box(driver,side*.29,.94,0,.14,.57,.15,'#5a796c');arm.rotation.z=side*.12
    box(driver,side*.32,.61,0,.12,.15,.14,'#c1a584')
  }
  const dog=new THREE.Group();dog.position.set(3.6,0,1);scene.add(dog)
  box(dog,0,.44,0,.35,.31,.68,'#ab8250')
  const head=new THREE.Group();head.position.set(0,.65,-.36);dog.add(head)
  box(head,0,0,0,.29,.3,.3,'#c39a63');box(head,0,-.05,-.2,.21,.14,.23,'#e0c28f')
  box(head,0,-.015,-.325,.12,.08,.055,'#27302c')
  for(const x of [-.15,.15]){box(head,x,.04,.03,.08,.3,.16,'#775b3e');box(head,x*.8,.04,-.15,.035,.035,.02,'#27302c')}
  for(const x of [-.12,.12])for(const z of [-.22,.23])box(dog,x,.18,z,.1,.35,.12,'#ab8250')
  const tail=new THREE.Group();tail.position.set(0,.5,.33);dog.add(tail)
  const tailTip=box(tail,0,.06,.17,.085,.085,.38,'#ab8250');tailTip.rotation.x=-.35
  return {update(t:number,motion:boolean,camera:THREE.Vector3,focus:THREE.Vector3,clearRadius=2.6){
    driver.rotation.z=motion?Math.sin(t*.7)*.008:0;head.rotation.y=motion?Math.sin(t*.55)*.13:0;tail.rotation.y=motion?Math.sin(t*3.1)*.25:0
    // Cut away foreground workshop dressing when orbiting. Decorative actors
    // stay behind the vehicle, never between the camera and its silhouette.
    const x=camera.x-focus.x,z=camera.z-focus.z
    backdrop.visible=z<-Math.abs(x)*.35
    const clear=(p:THREE.Vector3)=>((p.x-focus.x)*x+(p.z-focus.z)*z<0)&&Math.abs((p.x-focus.x)*z-(p.z-focus.z)*x)/Math.max(.001,Math.hypot(x,z))>clearRadius+.4
    driver.visible=clear(driver.position)
    dog.visible=clear(dog.position)
  }}
}
