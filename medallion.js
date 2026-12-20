import * as T from './three.module.min.js';
import paths from './disc-shape.js';

// Model units follow the original 1000 x 1000 artwork. Positive Y is up.
function makeDisc() {
  const circle = (r,y,count) => Array.from({length:count}, (_,i) => {
    const a=2*Math.PI*i/count;
    return new T.Vector2(r*Math.cos(a),y+r*Math.sin(a));
  });
  const loops = [circle(497,0,320),circle(34.5,355,96)];
  for (const path of paths) {
    const values=path.match(/-?[\d.]+/g).map(Number);
    const point=()=>new T.Vector2((values.shift()-307)*1.93,(806-values.shift())*1.98);
    const loop=[];
    let p=point();
    while(values.length){
      const curve=new T.CubicBezierCurve(p,point(),point(),point());
      loop.push(...curve.getPoints(32).slice(0,-1));
      p=curve.v3;
    }
    loops.push(loop);
  }
  const pos=[], normals=[], indices=[], front=[], back=[], inset=[];
  const half=28, fillet=8, steps=10;
  // Sweep a quarter circle from each flat face to each wall.
  const profile=[];
  for(let i=0;i<=steps;i++){
    const a=i*Math.PI/(2*steps);
    profile.push([fillet*(1-Math.sin(a)),half-fillet+fillet*Math.cos(a), Math.sin(a),Math.cos(a)]);
  }
  profile.push(...profile.slice().reverse().map(([d,z,s,c])=>[d,-z,s,-c]));
  loops.forEach((loop,h)=>{
    if(T.ShapeUtils.isClockWise(loop)!==Boolean(h)) loop.reverse();
    const count=loop.length, start=pos.length/3, edge=[];
    inset.push(edge);
    const outward=loop.map((p,i)=>{
      const v=loop[(i+1)%count].clone().sub(p).normalize();
      return new T.Vector2(v.y,-v.x);
    });
    profile.forEach(([d,z,s,c],j)=>{
      loop.forEach((p,i)=>{
        const n=outward[i].clone().add(outward[(i+count-1)%count]).normalize();
        const q=p.clone().addScaledVector(n,-d/n.dot(outward[i]));
        const k=pos.length/3, next=start+j*count+(i+1)%count;
        if(!j){front.push(k);edge.push(q)}
        else indices.push(k,next,k-count, next,next-count,k-count);
        if(j===profile.length-1) back.push(k);
        pos.push(q.x,q.y,z);
        normals.push(n.x*s,n.y*s,c);
      });
    });
  });
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(inset[0],inset.slice(1))){
    indices.push(front[a],front[b],front[c],back[c],back[b],back[a]);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  mesh.setIndex(indices);
  return mesh;
}

// Broad reflected studio panels, with a tighter strip along the rolled edges.
const vertexShader=`
varying vec3 vNormal, vEye, vLocal;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vNormal=normalMatrix*normal;
  vEye=-p.xyz;
  vLocal=position;
  gl_Position=projectionMatrix*p;
}`;
const fragmentShader=`
uniform sampler2D engraving;
varying vec3 vNormal, vEye, vLocal;
float band(float x,float mid,float width){
  float d=(x-mid)/width;
  return exp(-d*d);
}
void main(){
  vec3 n=normalize(vNormal), eye=normalize(vEye);
  vec3 r=reflect(-eye,n);
  float sweep=dot(r,vec3(.85,-.52,.04));
  float soft=dot(r,vec3(.32,.89,.31));
  float steel=.22+.13*(r.y+1.) + .31*band(sweep,-.084,.091)
    +.22*band(sweep,.16,.098)-.13*band(sweep,.04,.063)
    +.48*band(sweep,-.61,.14)+.46*band(sweep,.72,.10)
    +.31*band(soft,-.54,.18)-.19*band(soft,.61,.12);
  float edge=1.-smoothstep(20.,28.,abs(vLocal.z));
  steel+=edge*(.47*band(soft,.18,.048)-.15);
  float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  vec3 metal=vec3(clamp(steel,.065,.91))+vec3(-.007,0.,.009);
  metal=mix(metal,vec3(.93),.48*fresnel);
  float printMask=texture2D(engraving,vLocal.xy*.001+.5).a*step(27.99,vLocal.z);
  gl_FragColor=vec4(mix(metal,vec3(.96+.04*max(0.,n.z)),printMask),1.);
}`;

const preview=document.querySelector('.disc-preview'), dialog=document.querySelector('dialog');
const enlarged=dialog.querySelector('button');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(2*Math.atan(514/3300)*180/Math.PI,1,1,5000);
camera.position.z=3300;
let renderer,disc,active,drag,frame=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const velocity=new T.Vector3(), rotation=new T.Quaternion();
function render(){
  if(active && renderer && disc) renderer.render(scene,camera);
}
function stop(){cancelAnimationFrame(frame);frame=0}
function mount(){
  const target=dialog.open ? enlarged : preview;
  if(active!==target){
    stop();
    drag=null;
    active?.classList.remove('has-model');
    active=target;
  }
  if(!target.offsetWidth || !disc) return;
  const size=Math.min(2048,Math.ceil(target.querySelector('img').offsetWidth*Math.max(1.5,devicePixelRatio)));
  if(renderer.domElement.width!==size) renderer.setSize(size,size,false);
  if(renderer.domElement.parentNode!==target) target.append(renderer.domElement);
  render();
  target.classList.add('has-model');
}
let pending=0;
function rotate(axis,delta,queue=false){
  rotation.setFromAxisAngle(axis,delta);
  disc.quaternion.premultiply(rotation).normalize();
  if(!queue)render();
  else if(!pending) pending=requestAnimationFrame(()=>{pending=0;render()});
}
function coast(){
  let speed=velocity.length(),last=performance.now();
  if(reduced.matches || speed<.16)return;
  const axis=velocity.clone().normalize();
  function tick(now){
    const dt=Math.max(0,(now-last)/1000), decay=Math.exp(-2.45*dt);
    last=now;
    rotate(axis,speed*(1-decay)/2.45);
    speed*=decay;
    frame=speed>.05?requestAnimationFrame(tick):0;
  }
  frame=requestAnimationFrame(tick);
}
function move(e){
  if(e.pointerId!==drag?.id)return;
  const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
  if((!d.moved && Math.hypot(dx,dy)<5)||(!dx&&!dy))return;
  d.moved=true;
  const dt=Math.max(5,e.timeStamp-d.time);
  // One diameter of travel turns the disc over. Tangential rim drags also roll it.
  const twist=((d.y-d.cy)*dx-(d.x-d.cx)*dy)/d.radius;
  const step=new T.Vector3(dy,dx,twist*.72).multiplyScalar(Math.PI/(2*d.radius));
  const amount=step.length();
  velocity.lerp(step.clone().multiplyScalar(1000/dt).clampLength(0,14),1-Math.exp(-dt/36));
  rotate(step.normalize(),amount,true);
  Object.assign(d,{x:e.clientX,y:e.clientY,time:e.timeStamp});
}
function bind(control){
  let suppress=false;
  control.addEventListener('pointerdown',e=>{
    if(!disc || drag || !e.isPrimary || e.button!==0)return;
    const r=control.getBoundingClientRect();
    suppress=!!frame;
    stop();
    velocity.set(0,0,0);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,
      cx:r.left+r.width/2,cy:r.top+r.height/2,radius:control.querySelector('img').offsetWidth/2};
    control.setPointerCapture(e.pointerId);
  });
  control.addEventListener('pointermove',move);
  control.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    move(e);
    suppress ||= drag.moved;
    if(drag.moved && e.timeStamp-drag.time<90)coast();
    drag=null;
  });
  control.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null});
  control.addEventListener('click',e=>{
    if(suppress && e.detail){e.preventDefault();e.stopImmediatePropagation()}
    suppress=false;
  },true);
  control.addEventListener('keydown',e=>{
    const arrows={ArrowLeft:[0,-1,0],ArrowRight:[0,1,0],ArrowUp:[-1,0,0],ArrowDown:[1,0,0]};
    if(!disc || (!arrows[e.key] && e.key!=='Home'))return;
    e.preventDefault();
    stop();
    if(e.key==='Home'){disc.quaternion.identity();render()}
    else rotate(new T.Vector3(...arrows[e.key]),Math.PI/12);
  });
}
async function init(){
  const texture=await new T.TextureLoader().loadAsync('engraving.svg');
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(context){
    renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  }
  disc=new T.Mesh(makeDisc(),new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{engraving:{value:texture}}}));
  if(!renderer){
    const {softwareRenderer}=await import('./software-disc.js');
    renderer=softwareRenderer(disc,texture.image);
  }
  scene.add(disc);
  renderer.domElement.setAttribute('aria-hidden','true');
  renderer.domElement.addEventListener('webglcontextlost',()=>{stop();active?.classList.remove('has-model')});
  renderer.domElement.addEventListener('webglcontextrestored',mount);
  bind(preview);bind(enlarged);
  new MutationObserver(mount).observe(dialog,{attributes:true,attributeFilter:['open']});
  const observer=new ResizeObserver(mount);
  observer.observe(preview);observer.observe(enlarged);
  document.addEventListener('visibilitychange',stop);
  reduced.addEventListener('change',stop);
  mount();
}
init().catch(error=>console.warn('Using static medallion',error));
