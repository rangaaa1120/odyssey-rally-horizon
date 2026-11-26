/** Canvas-only listeners: pedals/steering are sibling DOM controls, never captured here. */
export class LookInput {
  private pointer:number|null=null
  private x=0
  private y=0
  constructor(private canvas:HTMLCanvasElement,private active:()=>boolean,private rotate:(x:number,y:number)=>void,private zoom:(amount:number)=>void){
    canvas.style.touchAction='none'
    canvas.addEventListener('pointerdown',this.down)
    canvas.addEventListener('pointermove',this.move)
    canvas.addEventListener('pointerup',this.up)
    canvas.addEventListener('pointercancel',this.up)
    canvas.addEventListener('lostpointercapture',this.up)
    canvas.addEventListener('wheel',this.wheel,{passive:false})
    canvas.addEventListener('contextmenu',this.context)
    window.addEventListener('blur',this.clear)
  }
  private down=(e:PointerEvent)=>{if(!this.active()||this.pointer!==null||e.button!==0)return;e.preventDefault();this.pointer=e.pointerId;this.x=e.clientX;this.y=e.clientY;this.canvas.setPointerCapture(e.pointerId)}
  private move=(e:PointerEvent)=>{
    if(!this.active())return
    if(this.pointer===e.pointerId){this.rotate(e.clientX-this.x,e.clientY-this.y);this.x=e.clientX;this.y=e.clientY}
    else if(e.pointerType==='mouse'&&e.buttons===0)this.rotate(e.movementX,e.movementY)
  }
  private up=(e:PointerEvent)=>{if(e.pointerId===this.pointer)this.clear()}
  clear=()=>{const id=this.pointer;this.pointer=null;if(id!==null&&this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id)}
  private wheel=(e:WheelEvent)=>{if(this.active()){e.preventDefault();this.zoom(Math.sign(e.deltaY)*.65)}}
  private context=(e:Event)=>{if(this.active())e.preventDefault()}
  dispose(){this.clear();const c=this.canvas;c.removeEventListener('pointerdown',this.down);c.removeEventListener('pointermove',this.move);c.removeEventListener('pointerup',this.up);c.removeEventListener('pointercancel',this.up);c.removeEventListener('lostpointercapture',this.up);c.removeEventListener('wheel',this.wheel);c.removeEventListener('contextmenu',this.context);window.removeEventListener('blur',this.clear)}
}
