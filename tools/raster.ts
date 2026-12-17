// Packed triangles -> interleaved GPU buffer. Bytes 6–8 are baked RGB.
export function expand(src:usize,dst:usize,n:u32):void{
 for(let i:u32=0;i<n;i++){
  let color=load<u32>(src+17)>>>8
  for(let j=0;j<3;j++){
    store<u64>(dst,load<u64>(src))
    store<u32>(dst+6,color)
    dst+=10;src+=6
  }
  src+=3
 }
}
// Raster fallback for systems without a WebGL context
let w:i32=0,h:i32=0,buf:usize=0,dep:usize=0,F:f32=1
let X:f32=0,Y:f32=0,Z:f32=0,C:f32=0,S:f32=0,U:f32=0,V:f32=0
const near:f32=.12,clip:usize=2048,poly:usize=2144
export function frame(width:i32,height:i32,buffer:usize,x:f32,y:f32,z:f32,c:f32,s:f32,u:f32,v:f32,f:f32):void{
 w=width;h=height;buf=buffer;dep=buf+w*h*4;F=f*f32(w)*.5
 X=x;Y=y;Z=z;C=c;S=s;U=u;V=v;memory.fill(buf,0,w*h*8)
}
let night:f32=0,amber:f32=0,lights:f32=0,atlas:usize=0
export function lighting(n:f32,a:f32,l:f32,map:usize):void{
 night=n;amber=a;lights=l;atlas=map
}
@inline function rgb(r:f32,g:f32,b:f32):u32 {
 return 0xff000000|u32(min<f32>(255,r))|(u32(min<f32>(255,g))<<8)|(u32(min<f32>(255,b))<<16)
}
function colorAtTime(color:u32):u32 {
 let p=f32(color>>>24),r=f32(color&255),g=f32(color>>8&255),b=f32(color>>16&255)
 let dusk=amber*(1-night)
 r=r*(1-.81*night+.10*dusk)+5*night+15*dusk
 g=g*(1-.73*night-.28*dusk)+7*night+2*dusk
 b=b*(1-.54*night-.46*dusk)+22*night+7*dusk
 if(p>250){
   r+=(255-r)*lights;g+=(254-g)*lights;b+=(210-b)*lights
 }else if(p>=169){
   let k=(p-170)/72,on=lights*(.57+.43*k)
   r+=(253-r)*on;g+=(158+67*k-g)*on;b+=(65+87*k-b)*on
 }else if(p>127){
   let k=lights*(.42+(p-128)*.013)
   r+=(f32(color&255)-r)*k;g+=(f32(color>>8&255)-g)*k;b+=(f32(color>>16&255)-b)*k
 }else if(p>0){
   r+=lights*p*1.22;g+=lights*p*.79;b+=lights*p*.355
 }
 return rgb(r,g,b)
}
function tri(a:usize,b:usize,c:usize,color:u32,layer:i32):void{
 let ground=layer==1||layer==4
 let x=load<f32>(a),y=load<f32>(a+4),z=load<f32>(a+8)
 let m=load<f32>(b),n=load<f32>(b+4),p=load<f32>(b+8)
 let r=load<f32>(c),s=load<f32>(c+4),t=load<f32>(c+8)
 let x0=max(0,i32(Mathf.floor(min(x,min(m,r))))),x1=min(w-1,i32(max(x,max(m,r))))
 let y0=max(0,i32(Mathf.floor(min(y,min(n,s))))),y1=min(h-1,i32(max(y,max(n,s))))
 let det=(m-x)*(s-y)-(n-y)*(r-x)
 if(x1<x0||y1<y0||Mathf.abs(det)<.12)return
 let du=(s-y)/det,dv=(y-n)/det,eu=(x-r)/det,ev=(m-x)/det
 for(let j=y0;j<=y1;j++){
  let u=(f32(x0)+.5-x)*du+(f32(j)+.5-y)*eu,v=(f32(x0)+.5-x)*dv+(f32(j)+.5-y)*ev
  for(let i=x0;i<=x1;i++,u+=du,v+=dv){
   if(u<-.00002||v<-.00002||u+v>1.00002)continue
   let offset:usize=(i+j*w)*4,d=z+(p-z)*u+(t-z)*v
   if(!ground&&load<f32>(dep+offset)>d)continue
   let pixel=color
   if(ground&&lights>.005){
    let rx=(f32(i)+.5-f32(w)*.5)/F,ry=V+(f32(j)+.5-f32(h)*.5)*U/F
    let qx=i32((f32(320)+X+(C*rx+S*ry)/d)*2.4),qy=i32((f32(210)-Y+(S*rx-C*ry)/d)*2.4)
    if(layer==4){
      qx=i32(f32(1024)+X+(C*rx+S*ry)/d);qy=1008+i32(f32(-210)-Y+(S*rx-C*ry)/d)
    }
    if(u32(qx)<1536 && u32(qy)<2032){
      let k=lights*f32(load<u8>(atlas+qx+qy*1536))
      pixel=rgb(f32(color&255)+.63*k,f32(color>>8&255)+.396*k,f32(color>>16&255)+.134*k)
    }
   }
   store<f32>(dep+offset,d);store<u32>(buf+offset,pixel)
  }
 }
}
export function draw(src:usize,count:i32,layer:i32):void{
 let scale:f32=layer==2?.133:layer>=3?.03125:.015625
 let vertical:f32=layer==2?.0625:.015625,offset:f32=layer>=3?200:0
 for(let i=0;i<count;i+=3,src+=30){
  let bits=31
  for(let j:usize=0;j<3;j++){
    let k=src+j*10,a=clip+j*12
    let x=f32(load<i16>(k))*scale-X,y=f32(load<i16>(k+2))*scale-Y-offset,z=f32(load<i16>(k+4))*vertical-Z
    let d=S*x+C*y,u=(C*x-S*y)*F,v=(d*U-z*V)*F,t=d*V+z*U
    let q=t*f32(w)*.5,r=t*f32(h)*.5
    bits&=(t<near?1:0)|(u < -q?2:0)|(u>q?4:0)|(v < -r?8:0)|(v>r?16:0)
    store<f32>(a,u);store<f32>(a+4,v);store<f32>(a+8,t)
  }
  if(bits!=0)continue
  let end=poly
  for(let j:usize=0;j<3;j++){
    let a=clip+j*12,b=clip+((j+1)%3)*12
    let x=load<f32>(a),y=load<f32>(a+4),t=load<f32>(a+8),u=load<f32>(b+8)
    if(t>=near){
     store<f32>(end,x/t+f32(w)*.5);store<f32>(end+4,y/t+f32(h)*.5);store<f32>(end+8,1/t);end+=12
    }
    if((t<near)!=(u<near)){
     let k=(near-t)/(u-t)
     store<f32>(end,(x+(load<f32>(b)-x)*k)/near+f32(w)*.5);store<f32>(end+4,(y+(load<f32>(b+4)-y)*k)/near+f32(h)*.5);store<f32>(end+8,1/near);end+=12
    }
  }
  let color=load<u32>(src+6)
  color=night+amber+lights>.001 ? colorAtTime(color) : color|0xff000000
  if(end>=poly+36)tri(poly,poly+12,poly+24,color,layer)
  if(end>=poly+48)tri(poly,poly+24,poly+36,color,layer)
 }
}
