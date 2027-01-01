// 개미 모델: 종류별 몸 만들기 + GPU 여섯 다리 관절 계산
// 몸 좌표: 가슴 한가운데가 원점, 앞이 +z, 위가 +y. 길이 1 이 몸길이쯤이고 s 로 키운다.
import * as THREE from 'three';
import {clamp,lerp,smooth,TAU,GLSL_NOISE} from '../src/util.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const TW=12;           // 개미 한 마리가 쓰는 텍셀 수
const HIP=[[.045,-.040,.095],[-.045,-.040,.095],[.048,-.045,.005],[-.048,-.045,.005],[.045,-.040,-.085],[-.045,-.040,-.085]];
const LEN=[[.235,.215,.105],[.25,.245,.115],[.305,.335,.135]];
const HOME=[[.275,.315],[.375,-.035],[.315,-.44]];
/* 종류: s 크기, hp 체력, sp 빠르기, m 무게(밀려나는 정도), hk 머리, gk 배(폭·높이·길이), mk 큰턱, lk 다리 */
export const KIND={
  worker:{name:'일개미',s:1.25,hp:18,sp:4.9,m:.8,hk:1,gk:[1,1,1],mk:1,lk:1,c:{h:[.046,.026,.016],t:[.060,.032,.018],g:[.026,.018,.014],l:[.15,.062,.024],b:[.17,.12,.06]}},
  soldier:{name:'병정개미',s:1.95,hp:125,sp:3.7,m:2.3,hk:1.62,gk:[1,1,.95],mk:1.9,lk:.95,c:{h:[.21,.034,.010],t:[.135,.026,.010],g:[.030,.013,.009],l:[.13,.030,.012],b:[.18,.08,.03]}},
  acid:{name:'불개미',s:1.5,hp:34,sp:4.6,m:1,hk:1.02,gk:[1.05,1.05,1.05],mk:1,lk:1.05,c:{h:[.36,.095,.022],t:[.50,.135,.028],g:[.020,.014,.012],l:[.33,.10,.025],b:[.22,.17,.06]}},
  wing:{name:'날개미',s:1.55,hp:20,sp:5,m:.9,hk:.86,gk:[.9,.9,1.12],mk:.7,lk:1,wing:1,c:{h:[.060,.030,.016],t:[.095,.045,.020],g:[.075,.034,.015],l:[.20,.095,.035],b:[.30,.17,.06]}},
  honey:{name:'꿀단지개미',s:1.45,hp:26,sp:2.9,m:1.4,hk:.9,gk:[2.05,1.95,1.25],mk:.8,lk:1.08,c:{h:[.24,.10,.025],t:[.28,.12,.028],g:[.95,.34,.022],l:[.30,.13,.03],b:[.20,.07,.015]}},
  queen:{name:'여왕개미',s:4.1,hp:1150,sp:3.1,m:12,hk:1.05,gk:[1.42,1.38,1.5],mk:1.45,lk:.92,tk:1.35,c:{h:[.075,.022,.012],t:[.060,.019,.011],g:[.050,.018,.011],l:[.13,.036,.015],b:[.42,.22,.06]}}};
for(const k in KIND){const K=KIND[k];K.id=k;K.h=.185*K.lk*(k=='queen'?1.12:1);K.home=[0,1,2,3,4,5].map(i=>[HOME[i>>1][0]*(i&1?-1:1)*K.lk,HOME[i>>1][1]*K.lk]);K.hips=HIP.map(h=>V(h[0]*(K.tk||1),h[1]*(K.tk||1),h[2]*(K.tk?1.15:1)));K.len=[0,1,2,3,4,5].map(i=>V(...LEN[i>>1]).multiplyScalar(K.lk));
  K.neck=V(0,.012,.155*(K.tk?1.16:1));K.mand=V(.046*K.hk,-.026*K.hk,.188*K.hk);K.anb=V(.034*K.hk,.036*K.hk,.158*K.hk);K.waist=V(0,-.012,-.150*(K.tk?1.16:1))}

/* ───── 메시 */
class Mesh3{constructor(d){this.d=d;this.p=[];this.n=[];this.c=[];this.q=[];this.i=[]}
  grid(nu,nv,fn){const o={p:V(),c:[1,1,1],q:[0,0,.35,0]},P=[],I=[],base=this.p.length/3;
    for(let i=0;i<=nu;i++)for(let j=0;j<nv;j++){fn(i/nu,j/nv,o);P.push(o.p.clone());this.c.push(...o.c);this.q.push(...o.q)}
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*nv+j,b=i*nv+(j+1)%nv,c=a+nv,d=b+nv;I.push(a,b,c,b,d,c)}
    const N=P.map(()=>V()),x=V(),y=V();for(let k=0;k<I.length;k+=3){const[a,b,c]=[I[k],I[k+1],I[k+2]];x.subVectors(P[b],P[a]);y.subVectors(P[c],P[a]);x.cross(y);N[a].add(x);N[b].add(x);N[c].add(x)}
    for(const e of[0,nu]){const s=V();for(let j=0;j<nv;j++)s.add(N[e*nv+j]);for(let j=0;j<nv;j++)N[e*nv+j].copy(s)}
    // 바깥을 보는지 확인하고 뒤집힌 것은 바로잡는다
    const ce=V();P.forEach(q=>ce.add(q));ce.divideScalar(P.length);let f=0;P.forEach((q,k)=>f+=x.subVectors(q,ce).dot(N[k]));if(f<0){N.forEach(q=>q.negate());for(let k=0;k<I.length;k+=3){const t=I[k+1];I[k+1]=I[k+2];I[k+2]=t}}
    P.forEach((q,k)=>{this.p.push(q.x,q.y,q.z);N[k].normalize();this.n.push(N[k].x,N[k].y,N[k].z)});for(const k of I)this.i.push(base+k)}
  seg(n,mn=3){return Math.max(mn,Math.round(n*this.d))}
  /* z 를 따라가는 관: rows=[z,rx,ry,y] */
  tube(part,rows,sides,nu,col,{leg=0,ro=.34,hair=0,def}={}){const T=(k,z)=>{let i=1;while(i<rows.length-1&&rows[i][0]<z)i++;const a=rows[i-1],b=rows[i],t=clamp((z-a[0])/(b[0]-a[0]));return lerp(a[k]||0,b[k]||0,t*t*(3-2*t)*.5+t*.5)},z0=rows[0][0],z1=rows[rows.length-1][0];
    nu=this.seg(nu,2);sides=this.seg(sides,4);this.grid(nu+2,sides,(u,v,o)=>{const i=Math.round(u*(nu+2)),e=i==0||i==nu+2?.02:1,z=lerp(z0,z1,clamp((i-1)/nu)),a=v*TAU;o.p.set(Math.cos(a)*T(1,z)*e,Math.sin(a)*T(2,z)*e+T(3,z),z);def?.(o.p,a,z);o.c=typeof col=='function'?col(z,a,o.p):col;o.q=[part,leg,ro,hair]})}
  ball(part,c,r,col,sg=14,rg=10,{ro=.34,hair=0,def}={}){sg=this.seg(sg,5);rg=this.seg(rg,4);this.grid(rg,sg,(u,v,o)=>{const t=u*Math.PI,a=v*TAU,n=V(Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a));o.p.set(n.x*r[0],n.y*r[1],n.z*r[2]);def?.(o.p,n);o.p.add(c);o.c=typeof col=='function'?col(n,o.p):col;o.q=[part,0,ro,hair]})}
  cone(part,a,b,r,col,leg=0){const d=b.clone().sub(a),z=d.clone().normalize(),x=(Math.abs(z.y)<.9?V(0,1,0):V(1,0,0)).cross(z).normalize(),y=z.clone().cross(x),s=this.seg(5,3);this.grid(2,s,(u,v,o)=>{const w=r*(1-u*.97);o.p.copy(a).addScaledVector(d,u).addScaledVector(x,Math.cos(v*TAU)*w).addScaledVector(y,Math.sin(v*TAU)*w);o.c=col;o.q=[part,leg,.28,0]})}
  build(){const g=new THREE.BufferGeometry(),A=(n,a,k)=>g.setAttribute(n,new THREE.Float32BufferAttribute(a,k));A('position',this.p,3);A('normal',this.n,3);A('color',this.c,3);A('aQ',this.q,4);g.setIndex(this.i);return g}}
const mixc=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)],mul=(a,k)=>a.map(x=>x*k);
/* d: 세밀함(1=가까이, .5=멀리, .36=그림자) */
export function antGeo(K,d){
  const g=new Mesh3(d),c=K.c,far=d<.45,q=K.id=='queen',sol=K.id=='soldier',tk=K.tk||1,zk=q?1.16:1;
  // 가슴: 앞가슴 혹 – 잘록한 가운데 – 뒷가슴
  const hump=q||K.wing?1.28:1;g.tube(0,[[-.158*zk,.030,.034,-.008],[-.125*zk,.050*tk,.056*tk,.0],[-.065*zk,.049*tk,.056*tk,.010],[-.020*zk,.043*tk,.048*tk*hump,.014],[.030*zk,.055*tk,.060*tk*hump,.020],[.090*zk,.064*tk,.062*tk*hump,.014],[.138*zk,.044,.044,.008],[.158*zk,.026,.028,.008]],16,22,(z,a)=>mul(c.t,1-.35*smooth(.018,0,Math.abs(z/zk+.035))-.25*smooth(.012,0,Math.abs(z/zk-.055))),{ro:.36,hair:.5});
  if(!far&&!K.wing&&!q)for(const s of[1,-1])g.cone(0,V(s*.022,.045,-.120),V(s*.034,.078,-.165),.010,c.t);
  // 허리마디와 배
  const[gw,gh,gl]=K.gk;g.tube(4,[[-.075,.018,.018,0],[-.052,.027,.050,.016],[-.040,.027,.055,.020],[-.022,.018,.024,.004],[.004,.016,.018,0]],8,7,c.t,{ro:.36});
  const G0=-.066,GL=.345*gl,bands=q?6:5;g.tube(4,[[G0-GL,.006,.006,-.030*gh],[G0-GL*.94,.034*gw,.032*gh,-.022*gh],[G0-GL*.76,.083*gw,.080*gh,-.006],[G0-GL*.50,.116*gw,.112*gh,.006],[G0-GL*.24,.104*gw,.100*gh,.006],[G0-GL*.07,.062*gw,.062*gh,.0],[G0,.020,.022,-.002]],18,26,(z,a)=>{const u=(G0-z)/GL*bands,f=u-Math.floor(u),e=smooth(.80,.97,f)*(u<bands-.4?1:0);
    if(K.id=='honey'){const pl=smooth(.15,.0,Math.abs(u/bands-.12))+smooth(.10,0,Math.abs(u/bands-.42))*smooth(.3,.9,Math.sin(a))+smooth(.10,0,Math.abs(u/bands-.72))*smooth(.3,.9,Math.sin(a));return mixc(c.g,c.b,clamp(pl))}return mixc(mul(c.g,1-.35*smooth(.10,.0,f)),c.b,e*.75)},{ro:K.id=='honey'?.14:.27,hair:K.id=='honey'?0:1,def:K.id=='honey'?null:(p,a,z)=>{const u=(G0-z)/GL*bands,f=u-Math.floor(u),k=1+.035*(f-.5)*(u<bands-.3?1:0);p.x*=k;p.y*=k}});
  // 머리: 뒤가 넓고 뒤통수가 살짝 팬 하트꼴
  const H=K.hk,hc=V(0,.006*H,.104*H);g.ball(1,hc,[.096*H,.074*H,.112*H],(n)=>mul(mixc(c.h,c.t,smooth(.2,-1,n.z)*.3),1-.25*smooth(.25,0,Math.abs(n.x))*smooth(.2,.9,n.z)),18,14,{ro:.33,hair:.6,def:(p,n)=>{const b=smooth(.1,-.9,n.z),f=smooth(.2,1,n.z);p.x*=1+(sol?.20:.10)*b-.20*f;p.z+=b*.040*H*smooth(.55,0,Math.abs(n.x));p.y*=1+.10*b-.12*f}});
  g.ball(1,V(0,-.016*H,.196*H),[.042*H,.022*H,.022*H],mul(c.h,.8),10,6);
  for(const s of[1,-1]){g.ball(1,V(s*.083*H,.026*H,.118*H),[.015*Math.sqrt(H),.027*Math.sqrt(H),.029*Math.sqrt(H)].map(x=>x*(K.wing||q?1.5:1)),[.006,.005,.005],10,8,{ro:.08});
    // 큰턱: 밖으로 휘었다가 안으로 모인다
    const M=K.mk*.92,P=[V(0,0,0),V(.022,.002,.045),V(.026,.0,.088),V(.004,-.004,.128),V(-.034,-.008,.150)].map(p=>V(p.x*M*s,p.y*M,p.z*M)),cv=new THREE.CatmullRomCurve3(P),mc=sol||q?[.055,.016,.010]:mul(c.h,.7),n=g.seg(9,3),sd=g.seg(7,4),T=V(),X=V(),pt=s>0?2:3;
    g.grid(n,sd,(u,v,o)=>{cv.getPoint(u,o.p);cv.getTangent(u,T);X.set(T.z,0,-T.x).normalize();const w=.021*M*Math.pow(1-u*.93,.65)*(u==0?.6:1),a=v*TAU;o.p.addScaledVector(X,Math.cos(a)*w).add(V(0,Math.sin(a)*w*.55,0));o.c=mixc(mc,[.02,.008,.006],smooth(.4,1,u));o.q=[pt,0,.22,0]});
    if(!far)for(let k=0;k<4;k++){const u=.50+k*.13;cv.getPoint(u,T);const dir=V(-s*.020,0,.006).multiplyScalar(M*(k==3?.7:1));g.cone(pt,T.clone().addScaledVector(dir,.2),T.clone().addScaledVector(dir,1.5),.0075*M,[.03,.010,.007])}
    // 더듬이: 첫 마디(자루) + 꺾인 채찍
    const e=s>0?5:6,A=.72*Math.sqrt(H)*(far?1.5:1);g.tube(e,[[0,.0075*A,.0075*A],[.02,.0065*A,.0065*A],[.165*K.lk,.0095*A,.0095*A]],6,5,c.l,{ro:.45});g.tube(e+2,[[0,.0070*A,.0070*A],[.07,.0080*A,.0080*A],[.19,.0105*A,.0105*A],[.235,.004,.004]],6,far?3:13,(z)=>mul(c.l,.75+.35*Math.abs(Math.sin(z*85))),{ro:.55,hair:.5,def:far?null:(p,a,z)=>{const k=1+.13*Math.sin(z*170);p.x*=k;p.y*=k}})}
  // 다리: 마디 안에서 z 는 0~1
  for(let L=0;L<6;L++){const b=(L>>1)==2?1.12:1,w=far?1.35:1,s=[c.l,mixc(c.l,c.t,.45)];
    g.tube(9,[[0,.0085*b*w,.0105*b*w],[.07,.0120*b*w,.0160*b*w],[.30,.0140*b*w,.0205*b*w],[.60,.0100*b*w,.0135*b*w],[.92,.0060*w,.0072*w],[1,.0085*w,.0090*w]],8,6,(z)=>mixc(s[1],s[0],smooth(0,.25,z)*.8),{leg:L,ro:.36,hair:.3});
    g.tube(9,[[0,.0068*w,.0074*w],[.12,.0058*w,.0066*w],[.45,.0078*w,.0100*w],[.85,.0068*w,.0078*w],[1,.0076*w,.0076*w]],7,5,(z)=>mixc(s[0],s[1],smooth(.5,1,z)*.6),{leg:L+8,ro:.42,hair:.6});
    g.tube(9,[[0,.0052*w,.0052*w],[.5,.0038*w,.0038*w],[.95,.0044*w,.0036*w],[1,.0016,.0016]],5,far?2:8,mul(s[0],.85),{leg:L+16,ro:.5,def:far?null:(p,a,z)=>{const k=1+.22*Math.sin(z*26);p.x*=k;p.y*=k}});
    if(!far){g.cone(9,V(0,-.008,.97),V(0,-.026,1.02),.0035,s[1],L+8);for(const e of[1,-1])g.cone(9,V(e*.002,0,.97),V(e*.014,-.004,1.10),.0026,s[1],L+16)}}
  return g.build()}
/* 날개(두 쌍) — 투명 재질로 따로 그린다 */
export function wingGeo(){const P=[],N=[],U=[],Q=[],I=[];for(const s of[1,-1])for(const r of[0,1]){const L=r?.50:.80,W=r?.17:.25,b=P.length/3,nu=10,nv=5;for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const u=i/nu,v=j/nv,w=W*Math.pow(Math.sin(Math.PI*Math.pow(u*.94+.03,.62)),.75);P.push(s*(u*L),0,-(v-.22)*w);N.push(0,1,0);U.push(u,v+r*2);Q.push(s>0?10:11,r,.2,0)}for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=b+i*(nv+1)+j;I.push(a,a+1,a+nv+1,a+1,a+nv+2,a+nv+1)}}
  const g=new THREE.BufferGeometry(),A=(n,a,k)=>g.setAttribute(n,new THREE.Float32BufferAttribute(a,k));A('position',P,3);A('normal',N,3);A('uv',U,2);A('aQ',Q,4);g.setIndex(I);return g}

/* ───── 셰이더: 텍셀 0 위치·크기 / 1 회전 / 2 머리 좌우·상하, 큰턱, 배 / 3 더듬이 둘, 날개 벌림·퍼덕임 / 4~9 발 / 10 번쩍임·배 좌우 */
const ANT=`attribute float aI;attribute vec4 aQ;uniform sampler2D uB;uniform vec3 uHip[6],uLen[6],uNeck,uMand,uAnb,uWaist;
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 rX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
vec3 rY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,c*v.z-s*v.x);}
vec3 rZ(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
vec4 TX(int k){return texelFetch(uB,ivec2(k,int(aI+.5)),0);}
void ant(inout vec3 p,inout vec3 n){int pt=int(aQ.x+.5);vec4 A=TX(0),Q=TX(1);
 if(pt==9){int li=int(aQ.y+.5),L=li%8,sg=li/8;vec3 h=A.xyz+qr(Q,uHip[L]*A.w),F=TX(4+L).xyz,up=qr(Q,vec3(0.,1.,0.)),le=uLen[L]*A.w;
  vec3 o=F-h;o-=up*dot(o,up);o=o/max(length(o),1e-4);vec3 an=F-o*le.z*.86+up*le.z*.42,d=an-h;float D=length(d);d/=max(D,1e-4);D=clamp(D,abs(le.x-le.y)*1.05+.001,(le.x+le.y)*.995);an=h+d*D;
  float a=(le.x*le.x-le.y*le.y+D*D)/(2.*D),q=sqrt(max(0.,le.x*le.x-a*a));vec3 po=up+o*.35;po-=d*dot(po,d);po=po/max(length(po),1e-4);vec3 k=h+d*a+po*q,t=an+normalize(F-an+1e-5)*le.z;
  vec3 a0=sg==0?h:sg==1?k:an,b0=sg==0?k:sg==1?an:t,z=normalize(b0-a0),x=cross(po,z);x=x/max(length(x),1e-4);vec3 y=cross(z,x);
  p=mix(a0,b0,p.z)+(x*p.x+y*p.y)*A.w;n=normalize(x*n.x+y*n.y+z*n.z*.2);return;}
 if(pt>=10){vec4 E=TX(3);float s=pt==10?1.:-1.,r=aQ.y,sp=mix(mix(-1.40,-1.52,r),mix(.16,-.34,r),E.z),fl=E.w*(1.-.15*r)*E.z;vec3 o=p;p=rZ(p,s*(fl+.10*(1.-E.z)));p=rY(p,-s*sp);n=rY(rZ(n,s*fl),-s*sp);p+=vec3(s*.022,.072,mix(.035,-.030,r));}
 else if(pt==4){vec4 H=TX(2);float yw=TX(10).y,b=H.w*(.55+.45*smoothstep(.02,.34,-p.z));p=rY(rX(p,b),yw)+uWaist;n=rY(rX(n,b),yw);}
 else if(pt!=0){vec4 H=TX(2),E=TX(3);
  if(pt==2||pt==3){float s=pt==2?1.:-1.;p=rY(p,s*H.z)+uMand*vec3(s,1.,1.);n=rY(n,s*H.z);}
  else if(pt>=5){bool L=pt==5||pt==7;float s=L?1.:-1.,w=L?E.x:E.y;
   if(pt>=7){float ya=-s*(.30+w*.35),pa=.95+w*.35;p=rY(rX(p,pa),ya);n=rY(rX(n,pa),ya);p.z+=.160;}
   float yb=s*(.72+w*.22),pb=-.62-w*.30;p=rY(rX(p,pb),yb)+uAnb*vec3(s,1.,1.);n=rY(rX(n,pb),yb);}
  p=rY(rX(p,H.y),H.x)+uNeck;n=rY(rX(n,H.y),H.x);}
 p=A.xyz+qr(Q,p*A.w);n=qr(Q,n);}`;
const unis=(tex,K)=>({uB:{value:tex},uHip:{value:K.hips},uLen:{value:K.len},uNeck:{value:K.neck},uMand:{value:K.mand},uAnb:{value:K.anb},uWaist:{value:K.waist}});
function mats(tex,K){const u=unis(tex,K),honey=K.id=='honey';
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:0,envMapIntensity:1.25});
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vL;varying vec4 vQ;varying vec3 vI;varying float vG2;\n'+ANT).replace('#include <beginnormal_vertex>','vec3 aP=position,aN=normal;ant(aP,aN);vec3 objectNormal=aN;').replace('#include <begin_vertex>','vec3 transformed=aP;vL=aQ.x>8.5&&aQ.x<9.5?vec3(position.xy,position.z*.26+aQ.y):position;vQ=aQ;vI=vec3(fract(sin(aI*12.989)*437.58),fract(sin(aI*78.23)*143.7),TX(10).x);vG2=TX(10).z;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vL;varying vec4 vQ;varying vec3 vI;varying float vG2;'+GLSL_NOISE)
      .replace('#include <color_fragment>',`#include <color_fragment>
       float gz=vn3(vL*vec3(150.,150.,70.)+vI.x*40.),ms=vn3(vL*34.+vI.y*30.);diffuseColor.rgb*=(.72+.56*vI.x)*(.80+.40*ms);
       float du=smoothstep(.52,.80,vn3(vL*17.+vI.x*70.)*.7+ms*.3)*${honey?'.15':'.42'}*(.5+.8*vI.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.095,.055),du);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vQ.z+.16*gz+.45*du,.06,1.);')
      .replace('#include <normal_fragment_maps>','normal=normalize(normal+(vec3(vn3(vL*120.),vn3(vL*120.+9.),vn3(vL*120.+21.))-.5)*.16*step(.15,vQ.z));')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
       {float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);reflectedLight.directDiffuse+=vec3(.85,.62,.36)*fr*vQ.w*(.10+.25*gz)*.55;
       ${honey?'if(vQ.x>3.5&&vQ.x<4.5)reflectedLight.directDiffuse+=diffuseColor.rgb*(.16+1.0*fr);':''}
       reflectedLight.directDiffuse+=(diffuseColor.rgb*2.2+vec3(.10,.07,.03))*vI.z*1.6;if(vQ.x>3.5&&vQ.x<4.5)reflectedLight.directDiffuse+=vec3(.55,.62,.10)*vG2;}`)};
  mat.customProgramCacheKey=()=>'ant'+(honey?1:0);
  const dep=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});dep.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+ANT).replace('#include <begin_vertex>','vec3 transformed=position,aN=vec3(0.,1.,0.);ant(transformed,aN);')};dep.customProgramCacheKey=()=>'antd';return{mat,dep,u}}
function wingMat(u){const m=new THREE.MeshStandardMaterial({color:0xfff0d0,roughness:.18,transparent:true,side:THREE.DoubleSide,depthWrite:false});m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vW;\n'+ANT).replace('#include <beginnormal_vertex>','vec3 aP=position,aN=normal;ant(aP,aN);vec3 objectNormal=aN;').replace('#include <begin_vertex>','vec3 transformed=aP;vW=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vW;').replace('#include <color_fragment>',`float u=vW.x,v=fract(vW.y*.9999),d=1.;for(int i=0;i<5;i++){float f=float(i);d=min(d,abs(v-(.10+.19*f+.10*sin(u*2.6+f)*(f*.25)))*1.5);}d=min(d,abs(fract(u*3.2+v*.5)-.5)*.9+step(.72,fract(u*1.6))*.3);d=min(d,min(v,1.-v)*1.3);
     float ve=smoothstep(.045,.012,d);diffuseColor=vec4(mix(vec3(.95,.80,.52),vec3(.16,.075,.03),ve),mix(.20,.85,ve));`)};m.customProgramCacheKey=()=>'antw';return m}

/* 한 종류를 그리는 묶음: 가까이(세밀) / 멀리(단순) / 그림자 */
export class AntDraw{
  constructor(scene,tex,K,max){const{mat,dep,u}=mats(tex,K);this.K=K;const mk=(geo,m,o={})=>{const g=new THREE.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);const a=new THREE.InstancedBufferAttribute(new Float32Array(max),1);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aI',a);g.instanceCount=0;const e=new THREE.Mesh(g,m);e.frustumCulled=false;e.receiveShadow=true;Object.assign(e,o);scene.add(e);return{e,g,a,n:0}};
    this.hi=mk(antGeo(K,K.id=='queen'?1.5:1),mat);this.lo=mk(antGeo(K,K.id=='queen'?.8:.44),mat);this.sh=mk(antGeo(K,K.id=='queen'?.6:.36),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}),{castShadow:true,customDepthMaterial:dep});this.sets=[this.hi,this.lo,this.sh];
    if(K.wing){this.wg=mk(wingGeo(),wingMat(u),{renderOrder:4});this.sets.push(this.wg)}this.tris=[this.hi,this.lo,this.sh].map(q=>q.g.index.count/3)}
  begin(){for(const q of this.sets)q.n=0}
  put(q,i){q.a.array[q.n++]=i}
  end(){for(const q of this.sets){q.g.instanceCount=q.n;q.e.visible=q.n>0;q.a.needsUpdate=true}}}
