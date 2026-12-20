// Orthographic fallback for browsers with hardware acceleration disabled.
// Project the same indexed geometry and depth-test the inner walls as well as the rim.
export function softwareRenderer(mesh,image){
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  const plate=document.createElement('canvas');
  plate.width=plate.height=2048;
  const source=plate.getContext('2d');
  source.drawImage(image,0,0);
  const mask=source.getImageData(0,0,2048,2048).data;
  const {position,normal}=mesh.geometry.attributes, ix=mesh.geometry.index.array;
  const vx=new Float32Array(position.count),vy=vx.slice(),vz=vx.slice(),glint=vx.slice();
  let size,pixels,depth;
  const band=(x,m,w)=>Math.exp(-(((x-m)/w)**2));
  function light(a,b){
    return Math.max(.085,Math.min(.90,.35+.32*band(a,-.084,.091)+.22*band(a,.16,.098)
      -.13*band(a,.04,.063)+.46*band(a,-.61,.14)+.46*band(a,.72,.10)
      +.31*band(b,-.54,.18)-.19*band(b,.61,.12)));
  }
  function draw(){
    mesh.updateMatrix();
    const m=mesh.matrix.elements, k=size/1028, half=size/2;
    const data=pixels.data;
    data.fill(0);depth.fill(-Infinity);
    for(let i=0;i<vx.length;i++){
      const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
      vx[i]=half+k*(m[0]*x+m[4]*y+m[8]*z);
      vy[i]=half-k*(m[1]*x+m[5]*y+m[9]*z);
      vz[i]=m[2]*x+m[6]*y+m[10]*z;
      const u=normal.getX(i),v=normal.getY(i),w=normal.getZ(i);
      const nz=m[2]*u+m[6]*v+m[10]*w;
      const rx=2*nz*(m[0]*u+m[4]*v+m[8]*w),ry=2*nz*(m[1]*u+m[5]*v+m[9]*w);
      glint[i]=Math.max(.06,light(.85*rx-.52*ry+.04*(2*nz*nz-1),.32*rx+.89*ry+.31*(2*nz*nz-1))-.14*(1-w*w));
    }
    const sign=Math.sign(m[10]);
    const rx=2*m[10]*m[8],ry=2*m[10]*m[9],rz=2*m[10]*m[10]-1;
    // Shade the flat faces in screen space, independent of triangulation.
    const ramp=new Uint8ClampedArray(2*size+1);
    for(let i=-size;i<=size;i++)ramp[i+size]=255*light(.85*rx-.52*ry+.04*rz+i*.31/size,.32*rx+.89*ry+.31*rz);
    for(let j=0;j<ix.length;j+=3){
      const a=ix[j],b=ix[j+1],c=ix[j+2];
      const x=vx[a],y=vy[a],bx=vx[b]-x,by=vy[b]-y,cx=vx[c]-x,cy=vy[c]-y;
      const det=bx*cy-by*cx;
      if(det>=-1e-8)continue;
      const face=normal.getZ(a)===sign && normal.getZ(b)===sign && normal.getZ(c)===sign;
      const left=Math.max(0,Math.ceil(Math.min(x,vx[b],vx[c]))),right=Math.min(size-1,Math.floor(Math.max(x,vx[b],vx[c])));
      const top=Math.max(0,Math.ceil(Math.min(y,vy[b],vy[c]))),bottom=Math.min(size-1,Math.floor(Math.max(y,vy[b],vy[c])));
      for(let py=top;py<=bottom;py++){
        // Long, narrow cap triangles cover very little of their bounding box.
        let lo=left,hi=right;
        if(face && right-left>6){
          const h=py-y;
          const ab=by ? Math.min(1,Math.max(0,h/by))*bx : 0;
          const ac=cy ? Math.min(1,Math.max(0,h/cy))*cx : cx;
          const bc=cy!==by ? bx+Math.min(1,Math.max(0,(h-by)/(cy-by)))*(cx-bx) : bx;
          if(h && by && cy && cy!==by){
            const crossesAB=h*(h-by)<=0, crossesAC=h*(h-cy)<=0;
            const start=crossesAB?ab:bc, end=crossesAC?ac:bc;
            lo=Math.max(left,Math.floor(x+Math.min(start,end)));
            hi=Math.min(right,Math.ceil(x+Math.max(start,end)));
          }
        }
        for(let px=lo;px<=hi;px++){
          const u=((px-x)*cy-(py-y)*cx)/det;
          if(u<-.00001 || u>1.00001)continue;
          const v=(bx*(py-y)-by*(px-x))/det,w=1-u-v;
          if(v<-.00001 || w<-.00001)continue;
          const z=vz[a]*w+vz[b]*u+vz[c]*v, id=py*size+px;
          if(z<=depth[id])continue;
          depth[id]=z;
          let tone;
          if(face){
            const dx=px-half,dy=half-py;
            tone=ramp[size+Math.round(.85*dx-.52*dy)];
            if(sign>0){
              const tx=1024+2.048*((m[0]*dx+m[1]*dy)/k+m[2]*z);
              const ty=1024-2.048*((m[4]*dx+m[5]*dy)/k+m[6]*z);
              const alpha=mask[4*(Math.floor(tx)+Math.floor(ty)*2048)+3];
              tone+=(255-tone)*alpha/255;
            }
          }else tone=255*(glint[a]*w+glint[b]*u+glint[c]*v);
          data[4*id]=tone-1;data[4*id+1]=tone;data[4*id+2]=tone+2;data[4*id+3]=255;
        }
      }
    }
    ctx.putImageData(pixels,0,0);
  }
  return {domElement:canvas,setSize(n){
    size=Math.min(n,800);
    canvas.width=canvas.height=size;
    pixels=ctx.createImageData(size,size);
    depth=new Float32Array(size*size);
  },render:draw};
}
