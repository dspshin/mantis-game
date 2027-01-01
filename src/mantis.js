// 거대한 넓은배사마귀(Hierodula patellifera): 절차적 몸 + 발이 땅에 붙는 걸음 + 자세 합성
import * as THREE from 'three';
import {clamp,lerp,smooth,damp,TAU,DEG,wrapA,Spring,ik2,noise2,GLSL_NOISE} from './util.js';
import {height} from './terrain.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), C=h=>new THREE.Color(h);
const gauss=(x,m,s)=>Math.exp(-(((x-m)/s)**2));
function tab(t,x){if(x<=t[0][0])return t[0][1];for(let i=1;i<t.length;i++)if(x<=t[i][0]){const k=(x-t[i-1][0])/(t[i][0]-t[i-1][0]);return lerp(t[i-1][1],t[i][1],k*k*(3-2*k))}return t[t.length-1][1]}

const NAMES=['thx','pro','head','ab0','ab1','ab2','ab3','ab4'];
for(const s of 'LR')NAMES.push('cox'+s,'fem'+s,'tib'+s,'tar'+s);
for(let i=0;i<4;i++)NAMES.push('lf'+i,'lt'+i,'ls'+i);
for(const s of 'LR'){NAMES.push('teg'+s);for(let k=0;k<6;k++)NAMES.push('rib'+s+k)}
for(const s of 'LR')NAMES.push('an'+s+0,'an'+s+1,'an'+s+2);
const ID=Object.fromEntries(NAMES.map((n,i)=>[n,i]));
const PROL=.98, ABL=.42, COX=.55, FEM=.82, TIB=.56, HK=1.34;
const LEGS=[{s:1,z:.0,a:.92,b:.98,hx:.95,hz:.62},{s:-1,z:.0,a:.92,b:.98,hx:.95,hz:.62},{s:1,z:-.36,a:1.12,b:1.25,hx:1.02,hz:-1.32},{s:-1,z:-.36,a:1.12,b:1.25,hx:1.02,hz:-1.32}];
const ANT=[.5,.5,.45], STAND=.97;

/* ───────── 메시 만들기 */
class GB{
  constructor(bind){this.bind=bind;this.p=[];this.c=[];this.si=[];this.sw=[];this.i=[];this.m=[];this.uv=[];this.nrm=[]}
  grid(nu,nv,fn,{wrap=true,cap0=false,cap1=false,flip=false}={}){
    const base=this.p.length/3,o={p:V(),c:C(0xffffff),b:0,w:null,m:[.45,.0],uv:[0,0]},cols=wrap?nv:nv+1;
    const P=[],I=[];
    for(let i=0;i<=nu;i++)for(let j=0;j<cols;j++){o.w=null;fn(i/nu,j/nv,o,i,j);
      const q=o.p.clone();if(!o.w)q.applyMatrix4(this.bind[o.b]);
      P.push(q);this.c.push(o.c.r,o.c.g,o.c.b);this.m.push(o.m[0],o.m[1]);this.uv.push(o.uv[0],o.uv[1]);
      const w=o.w||[[o.b,1]];for(let k=0;k<4;k++){this.si.push(w[k]?w[k][0]:0);this.sw.push(w[k]?w[k][1]:0)}}
    const q=(a,b,c,d)=>flip?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c);
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const j1=wrap?(j+1)%nv:j+1;q(i*cols+j,i*cols+j1,(i+1)*cols+j,(i+1)*cols+j1)}
    // 부드러운 법선
    const N=P.map(()=>V()),ab=V(),ac=V();
    for(let k=0;k<I.length;k+=3){const a=I[k],b=I[k+1],c=I[k+2];ab.subVectors(P[b],P[a]);ac.subVectors(P[c],P[a]);ab.cross(ac);N[a].add(ab);N[b].add(ab);N[c].add(ab)}
    if(cap0){const s=V();for(let j=0;j<cols;j++)s.add(N[j]);for(let j=0;j<cols;j++)N[j].lerp(s,.5)}
    for(let k=0;k<P.length;k++){N[k].normalize();this.p.push(P[k].x,P[k].y,P[k].z);this.nrm.push(N[k].x,N[k].y,N[k].z)}
    for(const k of I)this.i.push(base+k)}
  /* 뼈를 따라가는 관: rows=[[z,rx,ry,(y)]...] */
  limb(b,rows,sides,col,m=[.42,.35],{shape,n=0,x=0}={}){
    const L=rows[0][0],R=rows[rows.length-1][0],nu=n||Math.max(10,rows.length*4);
    const t1=rows.map(r=>[r[0],r[1]]),t2=rows.map(r=>[r[0],r[2]??r[1]]),t3=rows.map(r=>[r[0],r[3]??0]),t4=rows.map(r=>[r[0],r[4]??0]);
    this.grid(nu+2,sides,(u,v,o,i)=>{const k=clamp((i-1)/nu),z=lerp(L,R,k),a=v*TAU;let c=Math.cos(a),s=Math.sin(a);const e=(i==0||i==nu+2)?.02:1;
      let rx=tab(t1,z)*e,ry=tab(t2,z)*e;if(shape){const q=shape(a,z,k);rx*=q;ry*=q}
      o.b=b;o.p.set(x+tab(t4,z)+c*rx,tab(t3,z)+s*ry,z);if(typeof col=='function')col(z,a,o.c,k);else o.c.copy(col);o.m=m})}
  ball(b,c,r,col,m=[.3,.2],seg=18,ring=12,def){
    this.grid(ring,seg,(u,v,o)=>{const t=u*Math.PI,a=v*TAU;const n=V(Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a));
      o.b=b;o.p.set(n.x*r[0],n.y*r[1],n.z*r[2]);if(def)def(o.p,n);o.p.add(c);if(typeof col=='function')col(n,o.c);else o.c.copy(col);o.m=m})}
  spine(b,p,d,len,r,c0,c1,bend){ // 가시
    const z=d.clone().normalize(),x=Math.abs(z.y)<.9?V(0,1,0).cross(z).normalize():V(1,0,0).cross(z).normalize(),y=z.clone().cross(x);
    this.grid(5,6,(u,v,o)=>{const a=v*TAU,q=r*Math.pow(1-u,.75)*(u==1?0:1);o.b=b;
      o.p.copy(p).addScaledVector(z,u*len).addScaledVector(x,Math.cos(a)*q).addScaledVector(y,Math.sin(a)*q);if(bend)o.p.addScaledVector(bend,u*u*len);
      o.c.copy(c0).lerp(c1,smooth(.35,.85,u));o.m=[.28,.1]})}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.nrm,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setAttribute('aM',new THREE.Float32BufferAttribute(this.m,2));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.sw,4));g.setIndex(this.i);return g}
}
const G={body:C(0x517f27),top:C(0x3a641b),belly:C(0x8b9f4c),leg:C(0x608a30),pale:C(0x97a856),joint:C(0x8d9a48),tarsus:C(0x8a7c48),dark:C(0x1c120a),brown:C(0x6b3d15),yellow:C(0xe6cf7c),face:C(0x74983c),tooth:C(0x9a7636)};

function buildBody(bind){
  const g=new GB(bind),T=C(0),mix=(o,a,b,t)=>o.copy(a).lerp(b,clamp(t));
  // 앞가슴: 지붕 모양에 가장자리 테두리, 앞다리 위에서 넓어진다
  const pw=[[-.05,.10],[.05,.145],[.14,.138],[.3,.108],[.45,.104],[.6,.135],[.73,.182],[.83,.15],[.92,.105],[1.0,.075]],ph=[[-.05,.09],[.05,.125],[.2,.1],[.45,.088],[.65,.11],[.76,.125],[.9,.085],[1.0,.06]];
  g.grid(62,48,(u,v,o,i)=>{const t=lerp(-.05,1,u),a=v*TAU,e=(i==0||i==62)?.05:1,c=Math.cos(a),s=Math.sin(a);
    let rx=tab(pw,t)*e,ry=tab(ph,t)*e;const edge=gauss(Math.atan2(s,Math.abs(c)),.02,.13);
    rx*=1+edge*(.16+.03*Math.sin(t*150));if(s>0)ry*=.92+.14*gauss(c,0,.16)-.06*gauss(t,.70,.02)*(1-Math.abs(c));
    o.b=ID.pro;o.p.set(c*rx,s*ry,t*PROL);mix(o.c,G.belly,G.body,smooth(-.35,.1,s));o.c.lerp(G.top,smooth(.5,1,s)*.55);o.c.lerp(G.yellow,edge*.5);o.m=[.44,.25]});
  // 가운데·뒷가슴 → 배: 마디마다 살짝 겹치는 등판
  const AB=2.14,w0=(z)=>{const k=(-.3-z)/ABL,a=clamp(Math.floor(k),0,4),f=clamp(k-a-.5,-.5,.5);if(k<0)return k<-.5?[[ID.thx,1]]:[[ID.thx,-k*2*.5],[ID.ab0,1+k]];
    const b=f<0?Math.max(0,a-1):Math.min(4,a+1),q=Math.abs(f);return[[ID['ab'+a],1-q],[ID['ab'+b],q]]};
  g.grid(150,56,(u,v,o,i)=>{const z=lerp(.14,-.3-AB,u),a=v*TAU,c=Math.cos(a),s=Math.sin(a);let rx,ry,y=.01,cr=0,sg=0;
    if(z>-.3){const k=(.14-z)/.44;rx=lerp(.13,.215,smooth(0,1,k))+.03*Math.sin(Math.PI*k);ry=lerp(.11,.17,smooth(0,.8,k));y=.0;cr=gauss(k,.5,.06)*.6}
    else{const t=(-.3-z)/AB;const r=.3*Math.pow(Math.sin(Math.PI*clamp(t*.80+.17)),.62)*(1-.25*smooth(.72,1,t));rx=lerp(.215,r*1.22,smooth(0,.16,t));ry=lerp(.17,r*.74,smooth(0,.16,t));
      const q=t*7.2+.35;sg=q-Math.floor(q);cr=gauss(Math.min(sg,1-sg),0,.07);rx*=1+.035*sg-.055*cr;ry*=1+.05*sg-.07*cr;if(t>.965){const e=Math.sqrt(clamp(1-((t-.965)/.035)**2));rx*=e;ry*=e}}
    if(i==0||i==150){rx*=.05;ry*=.05}
    const side=gauss(s,-.02,.13);o.p.set(c*rx*(1+.05*side),y+s*ry*(s<0?1.05:1),z);
    o.w=w0(z);mix(o.c,G.belly,G.body,smooth(-.45,.15,s));o.c.lerp(G.pale,side*.55);o.c.lerp(G.yellow,cr*.35);o.c.multiplyScalar(1-.3*cr);o.m=[.46,.3]},{flip:true});
  for(const s of[1,-1]){ // 꼬리털
    const rows=[];for(let k=0;k<=9;k++)rows.push([-k*.034,.026*(1-k/11)*(k%2?.82:1.08)]);
    g.grid(20,8,(u,v,o)=>{const a=v*TAU,z=-u*.34,r=.027*(1-u*.9)*(1+.13*Math.sin(u*56));o.b=ID.ab4;o.p.set(s*(.06+u*.17)+Math.cos(a)*r,.06+u*.05+Math.sin(a)*r,-.32+z);o.c.copy(G.joint);o.m=[.5,.3]},{flip:true})}
  // 머리: 역삼각형 얼굴
  const H=ID.head;
  g.ball(H,V(0,0,0),[.24,.2,.15],(n,c)=>{mix(c,G.face,G.body,smooth(.2,-.4,n.z));c.lerp(G.pale,smooth(-.15,-.75,n.y)*.7);c.multiplyScalar(1-.18*smooth(.6,1,n.y))},[.4,.3],56,40,(p,n)=>{
    const k=n.y;p.x*=lerp(.34,1.0,smooth(-1.02,.4,k));if(k<0)p.y*=1.16;p.z*=lerp(.72,1,smooth(-1,.1,k));p.z+=.05*smooth(0,-1,k);
    if(n.z>0){p.z+=.022*gauss(n.x,0,.28)*gauss(k,.02,.2);p.z-=.02*gauss(k,-.28,.07)*gauss(n.x,0,.5)}p.y-=.02*gauss(n.x,0,.2)*smooth(.5,1,k)});
  // 방패판, 윗입술, 큰턱, 수염
  g.ball(H,V(0,-.088,.120),[.070,.040,.026],C(0x93b350),[.35,.3],24,14);
  g.ball(H,V(0,-.150,.122),[.054,.048,.026],C(0x8dae4b),[.35,.3],24,14);
  g.ball(H,V(0,-.212,.112),[.038,.040,.024],C(0x9ab458),[.35,.3],20,12);
  for(const s of[1,-1]){g.ball(H,V(s*.040,-.196,.096),[.026,.048,.028],C(0x8a8a3c),[.3,.1],14,12);
    const pal=(a,b,c,r)=>{const cv=new THREE.QuadraticBezierCurve3(a,b,c);g.grid(16,8,(u,v,o)=>{const p=cv.getPoint(u),q=v*TAU,rr=r*(1-.35*u)*(1+.10*Math.sin(u*19))*(u==1?.05:1);o.b=H;o.p.set(p.x+Math.cos(q)*rr,p.y,p.z+Math.sin(q)*rr);o.c.copy(G.joint);o.m=[.4,.4]})};
    pal(V(s*.055,-.19,.08),V(s*.11,-.23,.135),V(s*.085,-.315,.125),.0105);pal(V(s*.025,-.23,.09),V(s*.055,-.29,.14),V(s*.035,-.33,.11),.010);
    g.ball(H,V(s*.046,.046,.15),[.019,.019,.018],G.face,[.4,.3],12,8);
    g.ball(H,V(s*.026,.100,.143),[.0105,.0105,.009],C(0xb98a3a),[.08,0],12,8)}
  g.ball(H,V(0,.080,.156),[.0095,.0095,.008],C(0xb98a3a),[.08,0],12,8);
  // 더듬이
  for(const s of'LR')for(let k=0;k<3;k++){const L=ANT[k];g.grid(22,8,(u,v,o)=>{const a=v*TAU,q=(k+u)/3,r=.0125*(1-q*.72)*(1+.12*Math.sin(u*70));o.b=ID['an'+s+k];o.p.set(Math.cos(a)*r,Math.sin(a)*r,u*L);mix(o.c,G.leg,G.brown,q*.9);o.m=[.5,.3]})}
  // 앞다리
  for(const[s,sg]of[['L',1],['R',-1]]){const c=ID['cox'+s],f=ID['fem'+s],t=ID['tib'+s],r=ID['tar'+s];
    g.ball(c,V(0,0,0),[.085,.085,.09],G.leg,[.42,.3]);
    g.limb(c,[[0,.06,.07],[.05,.075,.092],[.16,.07,.088],[.35,.055,.07],[.48,.05,.056],[.55,.042,.048]],22,(z,a,o)=>{mix(o,G.leg,G.pale,smooth(.2,-.9,Math.sin(a))*.5)},[.4,.35],{shape:a=>1+.10*Math.cos(3*a+.5)});
    for(let k=0;k<4;k++)g.ball(c,V(-sg*.045,-.045,.12+k*.095),[.021-.002*k,.021-.002*k,.026],G.yellow,[.25,.5],12,8);
    for(let k=0;k<9;k++)g.spine(c,V(0,-.068+.02*k/9,.08+k*.05),V(0,-1,.25),.03,.009,G.leg,G.brown);
    g.ball(f,V(0,0,0),[.05,.056,.056],G.joint,[.38,.4]);
    g.limb(f,[[-.01,.035,.045],[.05,.052,.085],[.17,.064,.126],[.32,.063,.122],[.48,.053,.094],[.64,.043,.066],[.76,.036,.05],[.82,.033,.04]],26,(z,a,o)=>{const q=Math.sin(a);mix(o,G.leg,G.pale,smooth(0,-1,q)*.75);o.lerp(G.yellow,gauss(q,.96,.1)*.25);o.multiplyScalar(1-.10*smooth(.6,.8,z))},[.38,.4],{n:44,shape:a=>1+.05*Math.cos(2*a)+.05*gauss(Math.abs(wrapA(a+Math.PI/2)),.55,.2)});
    for(let k=0;k<13;k++){const z=.16+k*.047,y=-tab([[.05,.08],[.17,.118],[.32,.114],[.48,.088],[.64,.062],[.8,.045]],z);for(const q of[1,-1]){const L=(k%3==0?.085:k%3==1?.045:.06)*(1-.25*k/13);g.spine(f,V(q*.034,y+.012,z),V(q*.33,-1,.30),L,.0125,G.tooth,G.dark)}}
    for(let k=0;k<3;k++)g.spine(f,V(.0,-.1,.14+k*.05),V(0,-1,.1),.1-.01*k,.014,G.tooth,G.dark);
    g.ball(t,V(0,0,0),[.038,.044,.046],G.joint,[.36,.4]);
    g.limb(t,[[0,.028,.036],[.07,.034,.046],[.25,.031,.042],[.45,.025,.034],[.56,.02,.028]],18,(z,a,o)=>mix(o,G.leg,G.pale,smooth(0,-1,Math.sin(a))*.7),[.38,.4]);
    g.spine(t,V(0,-.005,.53),V(0,-.35,1),.19,.03,G.tooth,G.dark,V(0,-.75,-.05));
    for(let k=0;k<11;k++)for(const q of[1,-1])g.spine(t,V(q*.016,-.034,.07+k*.042),V(q*.28,-1,.5),.032+.022*k/11,.009,G.tooth,G.dark);
    g.limb(r,[[0,.014,.014],[.03,.018,.018],[.17,.012,.012],[.19,.017,.017],[.24,.011,.011],[.26,.015,.015],[.3,.01,.01],[.32,.014,.014],[.39,.009,.009],[.43,.003,.003]],10,(z,a,o)=>mix(o,G.leg,G.tarsus,z*2.2),[.5,.3],{n:44})}
  // 걷는 다리
  LEGS.forEach((l,i)=>{const a=ID['lf'+i],b=ID['lt'+i],c=ID['ls'+i],A=l.a,B=l.b;
    g.ball(a,V(0,0,.0),[.085,.095,.10],G.body,[.42,.3]);g.ball(a,V(0,0,.1),[.056,.062,.07],G.joint,[.4,.3]);
    g.limb(a,[[.06,.05,.055],[.16,.05,.062],[A*.4,.044,.054],[A*.75,.032,.036],[A*.93,.033,.037],[A,.036,.04]],20,(z,q,o)=>{mix(o,G.leg,G.pale,smooth(0,-1,Math.sin(q))*.5);o.lerp(G.joint,smooth(A*.88,A,z))},[.4,.4],{n:36,shape:q=>1+.05*Math.cos(4*q)});
    g.ball(a,V(0,0,A),[.04,.045,.043],G.joint,[.36,.4]);g.spine(a,V(0,.035,A-.02),V(0,.5,1),.05,.012,G.joint,G.brown);
    g.limb(b,[[0,.028,.032],[.08,.031,.035],[B*.3,.024,.027],[B*.8,.019,.021],[B*.95,.023,.025],[B,.022,.022]],16,(z,q,o)=>{mix(o,G.leg,G.joint,smooth(B*.7,B,z)*.7)},[.42,.4],{n:34});
    for(let k=0;k<9;k++)for(const q of[1,-1])g.spine(b,V(q*.014,-.018,.2+k*(B-.28)/9),V(q*.6,-1,.9),.034,.0065,G.leg,G.brown);
    for(const q of[1,-1])g.spine(b,V(q*.014,-.012,B-.02),V(q*.4,-.5,1),.07,.009,G.joint,G.brown);
    g.limb(c,[[0,.017,.017],[.05,.021,.02],[.11,.014,.013],[.13,.02,.018],[.165,.013,.012],[.18,.018,.017],[.21,.012,.011],[.225,.017,.016],[.26,.013,.012],[.275,.008,.008]],12,(z,q,o)=>mix(o,G.leg,G.tarsus,z*3.4),[.55,.3],{n:44});
    for(const q of[1,-1])g.spine(c,V(q*.006,0,.265),V(q*.55,.15,1),.06,.008,G.tarsus,G.dark,V(0,-.5,0))});
  return g.build()}

function buildEyes(bind){const g=new GB(bind);for(const s of[1,-1])g.ball(ID.head,V(s*.172,.066,.038),[.108,.132,.112],G.face,[.1,0],44,32,(p,n)=>{p.y*=1-.10*n.x*s;if(n.y<0)p.x*=1+.10*n.y});return g.build()}

const WL=2.34;
function buildWings(bind){
  const g=new GB(bind);
  for(const[s,sg]of[['L',1],['R',-1]]){ // 덮개날개
    g.grid(52,18,(u,v,o)=>{const z=-u*WL,t=clamp((u*WL-.08)/2.1);const w=(.30*Math.pow(Math.sin(Math.PI*clamp(t*.74+.14)),.6)*1.34)*(1-smooth(.84,1,u)*.9)*smooth(-.16,.12,u);
      const x=-.05+v*w*1.12,top=.235*Math.pow(Math.sin(Math.PI*clamp(t*.78+.16)),.6);let y=top*Math.sqrt(Math.max(.02,1-(Math.max(0,x)/(w*1.12+.02))**2))-.10;
      y+=(sg>0?.014:0)+.004*Math.sin(v*24+u*5);if(u<.06)y+=(1-u/.06)*.01;o.b=ID['teg'+s];o.p.set(sg*x,y,z);o.uv=[u,.5*v*.98+.004];o.c.setRGB(1,1,1);o.m=[.46,.16]},{wrap:false,flip:sg<0});
    // 뒷날개: 부챗살
    g.grid(18,30,(u,v,o)=>{const q=v*5,k=Math.min(4,Math.floor(q)),f=q-k;const len=lerp(2.12,1.28,Math.pow(v,1.1))*(1-.025*Math.cos(f*TAU));o.w=[[ID['rib'+s+k],1-f],[ID['rib'+s+(k+1)],f]];
      const pl=.03*Math.sin(f*Math.PI)*u*Math.sin(u*2);o.p.set(0,-pl-.0,-(.03+u*len));o.uv=[u,.505+.49*v];o.c.setRGB(1,1,1);o.m=[.34,.55]},{wrap:false,flip:sg>0})}
  return g.build()}

/* 날개 그림: 위 절반=덮개날개, 아래 절반=뒷날개 */
function wingTex(){
  const W=2048,H=1024,mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
  const ca=mk(),cb=mk(),a=ca.getContext('2d'),b=cb.getContext('2d');let sd=5;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  const y0=0,h=H/2;let gr=a.createLinearGradient(0,y0,0,h);gr.addColorStop(0,'#93b04e');gr.addColorStop(.12,'#688f34');gr.addColorStop(.5,'#527a28');gr.addColorStop(1,'#466c22');
  a.clearRect(0,0,W,H);a.fillStyle=gr;a.fillRect(0,0,W,h);b.fillStyle='#777';b.fillRect(0,0,W,H);
  for(let i=0;i<2600;i++){const x=R()*W,y=R()*h;a.fillStyle=R()<.5?'rgba(140,190,70,.05)':'rgba(20,60,10,.06)';a.beginPath();a.ellipse(x,y,20+R()*70,6+R()*16,0,0,7);a.fill()}
  const line=(pts,w,ca1,cb1)=>{for(const[g2,st]of[[a,ca1],[b,cb1]]){g2.strokeStyle=st;g2.lineWidth=w;g2.beginPath();pts.forEach((p,i)=>i?g2.lineTo(p[0],p[1]):g2.moveTo(p[0],p[1]));g2.stroke()}};
  const vy=(k,u)=>{const f=k/15;const fan=Math.pow(u,.55);return h*(lerp(.66,lerp(.06,1.02,f),fan)+.012*Math.sin(u*7+k))};
  for(let k=0;k<16;k++){const p=[];for(let i=0;i<=60;i++)p.push([i/60*W,vy(k,i/60)]);line(p,k%4==1?6.5:3.2,'rgba(150,196,86,.62)','#e8e8e8')}
  for(let k=0;k<15;k++)for(let i=0;i<150;i++){const u=.02+(i+R()*.9)/150*.97,y1=vy(k,u),y2=vy(k+1,u);if(Math.abs(y2-y1)<5)continue;const x=u*W,m=(y1+y2)/2;line([[x,y1],[x+R()*9-4,m],[x+R()*12-6,y2]],1.7,'rgba(138,186,80,.42)','#bdbdbd');if(R()<.55)line([[x,m],[x+W/150,m+R()*6-3]],1.3,'rgba(138,186,80,.34)','#aaa')}
  // 흰 무늬(넓은배사마귀의 특징)
  {const x=.53*W,y=.30*h;const g3=a.createRadialGradient(x,y,4,x,y,80);a.save();a.translate(x,y);a.scale(1,.42);a.fillStyle='rgba(40,60,15,.5)';a.beginPath();a.ellipse(0,0,86,76,0,0,7);a.fill();a.fillStyle='#f5f3dc';a.beginPath();a.ellipse(0,0,72,60,0,0,7);a.fill();a.restore();b.fillStyle='#fff';b.beginPath();b.ellipse(x,y,72,25,0,0,7);b.fill()}
  // 뒷날개
  const hx=h;let g4=a.createLinearGradient(0,0,W,0);g4.addColorStop(0,'rgba(226,150,110,.66)');g4.addColorStop(.35,'rgba(226,190,120,.44)');g4.addColorStop(.8,'rgba(190,205,120,.42)');g4.addColorStop(1,'rgba(140,180,80,.62)');a.fillStyle=g4;a.fillRect(0,hx,W,h);
  const vh=(k,u)=>hx+h*(k/20+.004*Math.sin(u*9+k*2));
  for(let k=0;k<=20;k++){const p=[];for(let i=0;i<=40;i++)p.push([i/40*W,vh(k,i/40)]);line(p,k%4==0?7:3.4,'rgba(120,110,40,.9)','#f0f0f0')}
  for(let k=0;k<20;k++)for(let i=0;i<80;i++){const x=(.05+.95*(i+R()*.7)/80)*W;line([[x,vh(k,x/W)],[x+R()*8-4,vh(k+1,x/W)]],1.8,'rgba(125,120,50,.62)','#c0c0c0')}
  const t=new THREE.CanvasTexture(ca);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.flipY=false;const t2=new THREE.CanvasTexture(cb);t2.anisotropy=8;t2.flipY=false;return[t,t2]}

const TRANS=`{ // 얇은 껍질을 통과해 뒤로 비치는 햇빛
 #if NUM_DIR_LIGHTS > 0
  vec3 sL=directLight.direction; float bk=saturate(dot(-normal,sL)*.6+.4)*(1.-saturate(dot(normal,sL)));
  float vs=pow(saturate(dot(normalize(-vViewPosition)*1.,sL)*.5+.5),3.);
  reflectedLight.directDiffuse+=diffuseColor.rgb*diffuseColor.rgb*3.2*directLight.color*vTr*bk*(.25+vs);
 #endif
}`;
function patch(mat,kind){
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aM;varying float vTr;varying float vRo;varying vec3 vB;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTr=aM.y;vRo=aM.x;vB=position;');
    let f=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTr;varying float vRo;varying vec3 vB;'+GLSL_NOISE);
    if(kind=='body'){f=f.replace('#include <color_fragment>',`#include <color_fragment>
      float mo=vn3(vB*9.)*.5+vn3(vB*31.)*.3+vn3(vB*74.)*.2; diffuseColor.rgb*=.42+1.1*mo*mo*1.5; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.25,1.08,.6),smoothstep(.55,.8,vn3(vB*5.+7.))*.5);
      float speck=smoothstep(.80,.9,vn3(vB*88.)); diffuseColor.rgb*=1.-.35*speck;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.34,.12),.30*smoothstep(.72,.86,vn3(vB*47.+11.)));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=clamp(vRo+.18*(vn3(vB*40.)-.5),.06,1.);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {float fd=1.-smoothstep(.25,.9,length(fwidth(vB))*70.);float hh=(vn3(vB*61.)*.0012+vn3(vB*133.+3.)*.0010)*fd*1.45;
       vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1);
       vec3 gd=sign(dt)*(dFdx(hh)*R1+dFdy(hh)*R2);normal=normalize(abs(dt)*normal-gd*2.2);}`)}
    if(kind=='wing')f=f.replace('#include <color_fragment>',`#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(.50,.52,.42),vec3(.95),smoothstep(.55,.8,min(diffuseColor.r,diffuseColor.b)*1.6))*(.75+.5*vn3(vB*6.));`);
    if(kind=='eye')f=f.replace('#include <color_fragment>',`#include <color_fragment>
      {vec3 vv=normalize(vViewPosition);float fc=saturate(dot(normalize(vNormal),vv));
       float band=.5+.5*sin(vB.y*150.);vec3 e=mix(vec3(.11,.20,.035),vec3(.30,.40,.11),smoothstep(-.02,.2,vB.y))*(.95+.05*band);
       float pu=smoothstep(.972,.988,fc);float ring=smoothstep(.90,.97,fc)*(1.-pu);e=mix(e,e*.55,ring*.6);e=mix(e,vec3(.008,.006,.004),pu);
       vec2 hx=vec2(atan(vB.z-.035,abs(vB.x)-.172)*46.,vB.y*420.);e*=.92+.08*sin(hx.x)*sin(hx.y);diffuseColor.rgb=e;}`);
    f=f.replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+TRANS);s.fragmentShader=f};
  mat.customProgramCacheKey=()=>'mantis-'+kind;return mat}

/* ───────── 자세 */
// 팔: [밑마디, 넓적다리, 종아리 각(도), 벌림(도)]
export const K={L0:0,L1:1,L2:2,L3:3,R0:4,R1:5,R2:6,R3:7,pro:8,pyaw:9,hyaw:10,hpit:11,hrol:12,bpit:13,byaw:14,brol:15,by:16,bz:17,bx:18,curl:19,wag:20,wing:21,NUM:22};
const pose=(L,R,o={})=>{const a=new Float32Array(K.NUM);a.set(L,0);a.set(R,4);a[K.pro]=40;for(const k in o)a[K[k]]=o[k];return a};
const PRAY=[-62,42,-128,9], PRAY2=[-58,46,-126,12];
export const POSES={
  idle:pose(PRAY,PRAY2,{pro:44}), walk:pose([-60,36,-132,8],[-60,36,-132,8],{pro:36}), run:pose([-52,18,-146,7],[-52,18,-146,7],{pro:17,bpit:-3,by:-.10}),
  hold:pose([-30,34,-112,2],[-30,34,-112,2],{pro:47}), holdrun:pose([-24,26,-118,2],[-24,26,-118,2],{pro:34,by:-.06}),
  threat:pose([26,84,-34,62],[26,84,-34,62],{pro:74,bpit:10,by:.20,bz:-.1,curl:-16,wing:1,hpit:-6}),
  air:pose([-38,30,-95,26],[-38,30,-95,26],{pro:24,bpit:8,curl:-10,wing:.72}),
  dead:pose([-85,-40,-150,40],[-70,-30,-140,55],{pro:-6,hrol:28,hpit:30,by:-.80,brol:9,curl:14}),
};
const k=(t,p,e='o')=>({t,p,e});
const mir=p=>{const q=p.slice();for(let i=0;i<4;i++){q[i]=p[i+4];q[i+4]=p[i]}for(const n of['pyaw','hyaw','hrol','byaw','brol','bx','wag'])q[K[n]]=-p[K[n]];return q};
const SL=[ // 왼팔 베기 (모으기 → 뻗어 가로지르기 → 거두기)
  k(.11,pose([-22,74,-62,78],[-66,48,-122,12],{pro:40,pyaw:20,byaw:9,bz:-.16,brol:4,hyaw:-10,wag:-.08}),'io'),
  k(.185,pose([-26,-6,-24,8],[-70,44,-126,20],{pro:12,pyaw:-4,byaw:-4,bz:.34,by:-.08,bpit:-5,wag:.06}),'i'),
  k(.245,pose([-32,-14,-46,-46],[-74,40,-128,26],{pro:9,pyaw:-30,byaw:-14,bz:.44,by:-.10,bpit:-6,brol:-5,hyaw:14,wag:.16}),'l'),
  k(.34,pose([-50,-4,-128,-44],[-72,42,-128,22],{pro:14,pyaw:-31,byaw:-13,bz:.36,by:-.07,hyaw:12,wag:.13})),
  k(.58,pose(PRAY,PRAY2,{pro:40}),'io')];
export const ACTS={
  slashL:{k:SL,hit:[.165,.25],end:.58,cancel:.33}, slashR:{k:SL.map(q=>({...q,p:mir(q.p)})),hit:[.165,.25],end:.58,cancel:.33},
  chop:{k:[k(.20,pose([44,104,-28,16],[44,104,-28,16],{pro:69,bpit:9,by:.16,bz:-.22,curl:-10,hpit:-8,wing:.10}),'io'),k(.25,pose([48,106,-26,16],[48,106,-26,16],{pro:71,bpit:10,by:.18,bz:-.23,curl:-11,wing:.12}),'l'),
    k(.335,pose([-34,-30,-52,7],[-34,-30,-52,7],{pro:-4,bpit:-9,by:-.22,bz:.50,curl:12,hpit:-16}),'i'),k(.47,pose([-38,-32,-70,9],[-38,-32,-70,9],{pro:-2,bpit:-8,by:-.20,bz:.46,curl:8,hpit:-12})),k(.86,pose(PRAY,PRAY2,{pro:42}),'io')],hit:[.30,.345],end:.86,cancel:.60},
  grab:{k:[k(.10,pose([-96,66,-116,13],[-96,66,-116,13],{pro:47,bz:-.26,by:-.08,bpit:2,curl:-5}),'io'),k(.17,pose([-22,-8,-30,13],[-22,-8,-30,13],{pro:8,bz:.62,by:-.12,bpit:-6,hpit:-12}),'i'),
    k(.215,pose([-24,-10,-140,5],[-24,-10,-140,5],{pro:7,bz:.66,by:-.12,bpit:-6,hpit:-12}),'l'),k(.27,pose([-26,-8,-158,4],[-26,-8,-158,4],{pro:8,bz:.62,by:-.11,bpit:-5,hpit:-10}),'l'),k(.56,pose([-32,34,-116,2],[-32,34,-116,2],{pro:46}),'io')],hit:[.155,.205],end:.56,cancel:.42},
  throw:{k:[k(.19,pose([40,112,10,0],[40,112,10,0],{pro:72,bpit:9,bz:-.30,by:.10,pyaw:-22,byaw:-10,curl:-9,wing:.08}),'io'),k(.245,pose([44,114,12,0],[44,114,12,0],{pro:73,bpit:9,bz:-.31,by:.10,pyaw:-23,byaw:-10,curl:-9}),'l'),
    k(.345,pose([-4,4,-10,2],[-4,4,-10,2],{pro:10,bpit:-7,bz:.56,by:-.10,pyaw:10,byaw:5,curl:8}),'i'),k(.45,pose([-24,-14,-34,8],[-24,-14,-34,8],{pro:4,bpit:-7,bz:.52,by:-.12,pyaw:16,byaw:7,curl:6})),k(.80,pose(PRAY,PRAY2,{pro:42}),'io')],rel:.318,end:.80,cancel:.58},
  slam:{k:[k(.22,pose([44,106,-6,2],[44,106,-6,2],{pro:72,bpit:10,bz:-.24,by:.18,curl:-10,wing:.1}),'io'),k(.27,pose([46,108,-4,2],[46,108,-4,2],{pro:73,bpit:10,bz:-.24,by:.19,curl:-10,wing:.1}),'l'),
    k(.355,pose([-36,-36,-130,4],[-36,-36,-130,4],{pro:-6,bpit:-9,by:-.25,bz:.44,curl:12,hpit:-16}),'i'),k(.50,pose([-38,-36,-90,8],[-38,-36,-90,8],{pro:-4,bpit:-8,by:-.22,bz:.40,curl:8,hpit:-12})),k(.90,pose(PRAY,PRAY2,{pro:42}),'io')],rel:.352,end:.90,cancel:.66},
  threat:{k:[k(.16,pose([-70,50,-130,8],[-70,50,-130,8],{pro:26,by:-.20,bz:-.05,curl:8,hpit:6}),'io'),k(.34,pose([28,86,-30,66],[28,86,-30,66],{pro:77,bpit:12,by:.26,bz:.02,curl:-20,wing:1.04,hpit:-8}),'o'),k(.50,POSES.threat,'io'),
    k(1.02,pose([24,82,-38,60],[24,82,-38,60],{pro:73,bpit:10,by:.19,bz:-.1,curl:-15,wing:.97,hpit:-5}),'io'),k(1.42,pose(PRAY,PRAY2,{pro:46}),'io')],hit:[.27,.30],end:1.42,cancel:1.08},
  crouch:{k:[k(.15,pose([-66,40,-134,8],[-66,40,-134,8],{pro:22,by:-.36,bz:-.10,bpit:5,curl:4}),'io'),k(.2,pose([-60,36,-130,10],[-60,36,-130,10],{pro:28,by:-.38,bz:-.10,bpit:9,curl:4}),'l')],end:.2},
  land:{k:[k(.07,pose([-44,10,-84,20],[-44,10,-84,20],{pro:4,by:-.44,bpit:-7,curl:16,hpit:-12,wing:.55}),'o'),k(.20,pose([-52,22,-108,16],[-52,22,-108,16],{pro:12,by:-.34,bpit:-4,curl:9,wing:.25}),'io'),k(.52,pose(PRAY,PRAY2,{pro:40}),'io')],end:.52,cancel:.20},
  hurt:{k:[k(.06,pose([-78,52,-130,20],[-50,60,-122,24],{pro:52,bz:-.14,brol:5,pyaw:10,hrol:12}),'o'),k(.30,pose(PRAY,PRAY2,{pro:44}),'io')],end:.30,cancel:0},
  groom:{k:[k(.5,pose([-8,76,-88,-12],[-64,40,-128,10],{pro:40,hpit:20,hrol:-15,hyaw:12}),'io'),k(.85,pose([0,92,-70,-16],[-64,40,-128,10],{pro:41,hpit:10,hrol:-20,hyaw:15}),'io'),k(1.2,pose([-10,74,-92,-12],[-64,41,-128,10],{pro:40,hpit:24,hrol:-13,hyaw:11}),'io'),
    k(1.55,pose([0,92,-70,-16],[-64,40,-128,10],{pro:41,hpit:10,hrol:-20,hyaw:15}),'io'),k(1.95,pose([-10,74,-92,-12],[-64,40,-128,10],{pro:40,hpit:22,hrol:-12,hyaw:10}),'io'),k(2.5,pose(PRAY,PRAY2,{pro:44}),'io')],end:2.5,cancel:0},
};
const EZ={l:x=>x,o:x=>1-(1-x)**3,i:x=>x*x,io:x=>x*x*(3-2*x)};

const X=V(1,0,0),Y=V(0,1,0),Zv=V(0,0,1);
export class Mantis{
  constructor(S=1.55){
    this.S=S;this.pos=V();this.yaw=0;this.vel=V();this.w=0;this.air=0;this.vy=0;this.flying=false;
    const bind=NAMES.map(()=>new THREE.Matrix4());
    bind[ID.pro].makeTranslation(0,.04,.06);bind[ID.head].makeTranslation(0,.06,1.16);for(let i=0;i<5;i++)bind[ID['ab'+i]].makeTranslation(0,0,-.3-ABL*i);
    for(const s of'LR'){bind[ID['teg'+s]].makeTranslation(0,.1,-.15)}
    this.bones=NAMES.map(()=>{const b=new THREE.Bone();b.matrixAutoUpdate=false;b.matrixWorldAutoUpdate=false;return b});
    this.skel=new THREE.Skeleton(this.bones,bind.map(m=>m.clone().invert()));
    const mat=patch(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.45,clearcoat:.22,clearcoatRoughness:.3,envMapIntensity:1}),'body');
    const eye=patch(new THREE.MeshPhysicalMaterial({roughness:.16,clearcoat:1,clearcoatRoughness:.06}),'eye');
    const[wt,wb]=wingTex();const wing=patch(new THREE.MeshStandardMaterial({map:wt,bumpMap:wb,bumpScale:1.6,roughness:.42,side:THREE.DoubleSide,transparent:true,alphaTest:.02}),'wing');
    this.group=new THREE.Group();this.mats=[mat,eye,wing];
    for(const[g,m]of[[buildBody(bind),mat],[buildEyes(bind),eye],[buildWings(bind),wing]]){const o=new THREE.SkinnedMesh(g,m);o.bindMode='detached';o.bind(this.skel,new THREE.Matrix4());o.frustumCulled=false;o.castShadow=o.receiveShadow=true;this.group.add(o)}
    this.group.children[2].material.shadowSide=THREE.DoubleSide;
    this.feet=LEGS.map((l,i)=>({l,i,p:V(),from:V(),to:V(),sw:false,t:0,d:.2}));
    this.phase=0;this.cur=POSES.idle.slice();this.act=null;this.at=0;this.aw=0;this.snap=this.cur.slice();this.time=0;this.still=0;
    this.sp={by:new Spring(0,3.2,.45),pit:new Spring(0,2.6,.55),rol:new Spring(0,2.4,.5),wag:new Spring(0,1.9,.32),cur:new Spring(0,2.2,.32),hy:new Spring(0,5,.85),hp:new Spring(0,5,.85),hr:new Spring(0,4,.7),lean:new Spring(0,2.2,.6)};
    this.an=[0,1].map(()=>({a:new Spring(0,2.6,.25),b:new Spring(0,2.2,.25)}));this.look=null;this.sac={t:0,y:0,p:0,r:0};this.events=[];this.dead=false;this.holding=false;this.clap={L:null,R:null};
    this.J={};for(const n of['O','neck','head','shL','shR','elL','elR','knL','knR','tpL','tpR','grip','gripL','gripR','ab0','ab1','ab2','ab3','ab4','tip'])this.J[n]=V();this.J.hip=LEGS.map(()=>V());this.J.knee=LEGS.map(()=>V());this.J.ank=LEGS.map(()=>V());
    this.Mb=new THREE.Matrix4();this.Qb=new THREE.Quaternion();this.reset()}
  reset(x=0,z=0,yaw=0){this.pos.set(x,height(x,z),z);this.yaw=yaw;this.vel.set(0,0,0);this.dead=false;this.holding=false;this.act=null;this.aw=0;this.flying=false;this.air=0;this.cur.set(POSES.idle);
    for(const f of this.feet){this.homeW(f.l,f.p);f.sw=false}}
  homeW(l,out,fx=0,fz=0,wide=1){const S=this.S,c=Math.cos(this.yaw),s=Math.sin(this.yaw),x=l.s*l.hx*S*wide,z=l.hz*S;out.set(this.pos.x+x*c+z*s+fx,0,this.pos.z-x*s+z*c+fz);out.y=height(out.x,out.z);return out}
  play(n){this.act=ACTS[n];this.aname=n;this.at=0;this.fired={};this.snap.set(this.cur);this.still=0;return this.act}
  get fwd(){return V(Math.sin(this.yaw),0,Math.cos(this.yaw))}
  can(){return !this.act||this.at>=(this.act.cancel??this.act.end)}
  aim(name,p,dir,up,s=this.S,sx=1){const b=this.bones[ID[name]].matrixWorld,z=aZ.copy(dir).normalize(),x=aX.crossVectors(up,z);if(x.lengthSq()<1e-7)x.crossVectors(Zv,z);x.normalize();const y=aY.crossVectors(z,x);
    const e=b.elements,q=s*sx;e[0]=x.x*q;e[1]=x.y*q;e[2]=x.z*q;e[3]=0;e[4]=y.x*q;e[5]=y.y*q;e[6]=y.z*q;e[7]=0;e[8]=z.x*s;e[9]=z.y*s;e[10]=z.z*s;e[11]=0;e[12]=p.x;e[13]=p.y;e[14]=p.z;e[15]=1}
  update(dt){
    const S=this.S,J=this.J,sp=this.sp;this.time+=dt;const T=this.time;
    const speed=Math.hypot(this.vel.x,this.vel.z),run=smooth(5.2,9,speed),walk=smooth(.15,2.2,speed);
    /* 1. 발걸음 */
    const eff=speed+Math.abs(this.w)*1.25*S*.62,stride=lerp(1.25,3.1,smooth(1,10,eff))*S/1.55,duty=lerp(.70,.54,smooth(2,9,eff)),OFF=[0,.5,.56,.06];
    const P0=this.phase;if(!this.flying){if(eff>.18){this.phase+=dt*eff/stride*duty;this.still=0}else this.still+=dt}
    const cyc=stride/duty/Math.max(eff,.2),swT=clamp(cyc*(1-duty),.11,.34);
    for(const f of this.feet){
      if(this.flying){f.sw=false;continue}
      if(f.sw){f.t+=dt/f.d;const k=clamp(f.t),rem=(1-k)*f.d;const st=Math.min(.5*duty*cyc,.42);
        this.homeW(f.l,f.to,0,0,lerp(1,.9,run));const a=this.w*(rem+st);const rx=f.to.x-this.pos.x,rz=f.to.z-this.pos.z,c=Math.cos(a),s=Math.sin(a);
        f.to.x=this.pos.x+rx*c+rz*s+this.vel.x*(rem+st);f.to.z=this.pos.z-rx*s+rz*c+this.vel.z*(rem+st);f.to.y=height(f.to.x,f.to.z);
        const e=k*k*(3-2*k);f.p.lerpVectors(f.from,f.to,e);f.p.y+=Math.sin(Math.PI*Math.pow(k,.82))*(.20+.16*walk+.12*run)*S*.75;if(k>=1){f.sw=false;f.p.copy(f.to);this.events.push({n:'step',p:f.p.clone(),v:speed})}}
      else{const ph=(this.phase+OFF[f.i])%1,p0=(P0+OFF[f.i])%1;this.homeW(f.l,_a);const dev=Math.hypot(_a.x-f.p.x,_a.z-f.p.z);
        const other=this.feet[f.i^1].sw||this.feet[(f.i+2)%4].sw;let go=false;
        if(eff>.18){if(p0<duty&&ph>=duty)go=true;if(dev>stride*.92+.25*S)go=true}else if(dev>.16*S&&!other&&this.still>.05)go=true;
        if(go){f.sw=true;f.t=0;f.from.copy(f.p);f.d=eff>.18?swT:.26}}}
    /* 2. 자세 합성 */
    const base=this.dead?POSES.dead:this.flying?POSES.air:null,c=this.cur,A=tmpP;
    if(base)A.set(base);else{const i=this.holding?POSES.hold:POSES.idle,w=this.holding?POSES.hold:POSES.walk,r=this.holding?POSES.holdrun:POSES.run;for(let n=0;n<K.NUM;n++)A[n]=lerp(lerp(i[n],w[n],walk),r[n],run)}
    if(!this.dead){const br=Math.sin(T*1.7),p2=this.phase*TAU; // 숨쉬기, 바람에 흔들리는 나뭇잎 같은 걸음
      const idle=1-walk;A[K.bx]+=idle*(.055*Math.sin(T*2.3)+.03*Math.sin(T*3.9+1))+walk*(1-run*.6)*.075*Math.sin(p2);
      A[K.bz]+=walk*(1-run)*.085*Math.sin(p2*2+.7)+idle*.02*Math.sin(T*1.3);A[K.brol]+=walk*(1.6+1.5*run)*Math.sin(p2+.5)+idle*1.1*Math.sin(T*2.3+.5);
      A[K.byaw]+=walk*(2.2+2.4*run)*Math.sin(p2+1.3);A[K.by]+=.012*br+walk*(.02+.035*run)*Math.sin(p2*2);A[K.pro]+=1.4*br+walk*(1.6+2*run)*Math.sin(p2*2+.9);A[K.wag]-=walk*(.05+.06*run)*Math.sin(p2+.2);
      A[K.L1]+=2.5*Math.sin(T*1.1)+walk*3*Math.sin(p2*2);A[K.R1]+=2.5*Math.sin(T*1.1+.9)+walk*3*Math.sin(p2*2+.8);A[K.L0]+=1.5*Math.sin(T*.9);A[K.R0]+=1.5*Math.sin(T*.9+.7)}
    if(this.act){const a=this.act;this.at+=dt;let t=this.at,ks=a.k,i=0;while(i<ks.length&&t>ks[i].t)i++;
      if(i>=ks.length){tmpA.set(ks[ks.length-1].p)}else{const p0=i?ks[i-1].p:this.snap,t0=i?ks[i-1].t:0,u=EZ[ks[i].e]((t-t0)/(ks[i].t-t0));for(let n=0;n<K.NUM;n++)tmpA[n]=lerp(p0[n],ks[i].p[n],u)}
      const last=ks.length>1?ks[ks.length-2].t:0,w=ks.length>2?1-smooth(last,a.end,t):1;for(let n=0;n<K.NUM;n++)c[n]=lerp(A[n],tmpA[n],w);
      if(t>=a.end){this.act=null;this.events.push({n:'end',a:this.aname})}}
    else{const l=this.dead?4:this.flying?11:10;for(let n=0;n<K.NUM;n++)c[n]=damp(c[n],A[n],l,dt)}
    /* 3. 몸통: 네 발이 디딘 땅에 맞춘다 */
    let fy=0,fr=0,bk=0,lf=0,rt=0;for(const f of this.feet){const y=f.sw?lerp(f.from.y,f.to.y,clamp(f.t)):f.p.y;fy+=y/4;(f.i<2)?fr+=y/2:bk+=y/2;(f.l.s>0)?lf+=y/2:rt+=y/2}
    if(!this.flying)this.pos.y=fy;const gpit=this.flying?0:Math.atan2(fr-bk,1.95*S),grol=this.flying?0:Math.atan2(lf-rt,1.95*S);
    const yy=this.flying?0:sp.by.step(0,dt);const pit=sp.pit.step(gpit*.75,dt),rol=sp.rol.step(grol*.7,dt);const lean=sp.lean.step(this.flying?0:clamp(this.w*speed*.012,-.16,.16),dt);
    _e.set(-(c[K.bpit]*DEG+pit),this.yaw+c[K.byaw]*DEG,0,'YXZ');this.Qb.setFromEuler(_e);_q.setFromAxisAngle(Zv,c[K.brol]*DEG+rol+lean);this.Qb.multiply(_q);
    const Q=this.Qb,O=J.O,cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),bx=c[K.bx]*S,bz=c[K.bz]*S;
    O.set(this.pos.x+bx*cy+bz*sy,this.pos.y+(STAND+c[K.by]+yy)*S,this.pos.z-bx*sy+bz*cy);
    const L2=(x,y,z,o)=>o.set(x*S,y*S,z*S).applyQuaternion(Q).add(O),D=(x,y,z,o)=>o.set(x,y,z).applyQuaternion(Q);
    const up=D(0,1,0,_up);this.aim('thx',O,D(0,0,1,_a),up);
    /* 앞가슴 */
    const pp=c[K.pro]*DEG,py=c[K.pyaw]*DEG,pd=D(Math.sin(py)*Math.cos(pp),Math.sin(pp),Math.cos(pp)*Math.cos(py),_pd),pu=D(-Math.sin(py)*Math.sin(pp),Math.cos(pp),-Math.sin(pp)*Math.cos(py),_pu);
    const pb=L2(0,.04,.06,_pb);this.aim('pro',pb,pd,pu);J.neck.copy(pb).addScaledVector(pd,PROL*S);
    /* 머리: 시선은 따로 움직이고 몸이 흔들려도 안정된다 */
    this.sac.t-=dt;if(this.sac.t<0){this.sac.t=.5+Math.random()*1.6;this.sac.y=(Math.random()-.5)*26;this.sac.p=(Math.random()-.5)*12;this.sac.r=(Math.random()-.5)*16}
    const calm=(this.act||this.dead||this.flying)?0:1;let ty=this.sac.y*calm*(this.look?.25:1),tp=this.sac.p*calm*.6;
    if(this.look&&!this.dead){_b.subVectors(this.look,J.head);ty+=clamp(wrapA(Math.atan2(_b.x,_b.z)-this.yaw)/DEG,-68,68)*(this.act?.6:.95);tp+=clamp(-Math.atan2(_b.y,Math.hypot(_b.x,_b.z))/DEG,-20,34)*.8}
    const hy=sp.hy.step(ty,dt)+c[K.hyaw]+c[K.pyaw]*.4,hp=sp.hp.step(tp,dt)+c[K.hpit],hr=sp.hr.step(this.sac.r*calm,dt)+c[K.hrol]-c[K.brol]*.8;
    J.head.copy(J.neck).addScaledVector(pd,.075*S*HK).addScaledVector(up,.055*S);J.head.addScaledVector(D(0,0,1,_a),.045*S);
    _e.set(hp*DEG+.10,this.yaw+hy*DEG,0,'YXZ');_hq.setFromEuler(_e);_q.setFromAxisAngle(Zv,hr*DEG);_hq.multiply(_q);
    this.aim('head',J.head,_a.set(0,0,1).applyQuaternion(_hq),_b.set(0,1,0).applyQuaternion(_hq),S*HK);
    /* 더듬이: 늦게 따라오는 채찍 */
    for(let i=0;i<2;i++){const s=i?-1:1,n='an'+(i?'R':'L'),a=this.an[i],ta=.16*Math.sin(T*(1.9+i*.23)+i*2)+.09*Math.sin(T*5.3+i*4)-clamp(speed*.05,0,.5),tb=s*(.34+.13*Math.sin(T*1.43+i*1.7));
      const e1=a.a.step(ta-(c[K.bpit]+c[K.pro]-40)*.006,dt),e2=a.b.step(tb-this.w*.10,dt);const p=_c.set(s*.046,.055,.16).multiplyScalar(S*HK).applyQuaternion(_hq).add(J.head);
      for(let k=0;k<3;k++){const pt=1.0-k*.46+e1*(1+k*.9),yw=e2*(1+k*.55);_d.set(Math.sin(yw)*Math.cos(pt),Math.sin(pt),Math.cos(pt)*Math.cos(yw)).applyQuaternion(_hq).normalize();this.aim(n+k,p,_d,_b.set(0,1,0).applyQuaternion(_hq),S);p.addScaledVector(_d,ANT[k]*S)}}
    /* 배: 관성으로 흔들린다 */
    const wag=sp.wag.step(clamp(-this.w*.03,-.10,.10)+c[K.wag]*.6,dt),cur=sp.cur.step(c[K.curl]*DEG/4+(this.flying?clamp(-this.vy*.008,-.12,.12):0),dt);let ap=.055,ay=0;const q0=L2(0,0,-.3,_c);
    for(let i=0;i<5;i++){ap+=cur*(.16+i*.26);ay+=wag*(.18+i*.24);D(Math.sin(ay)*Math.cos(ap),Math.sin(ap),Math.cos(ap)*Math.cos(ay),_d);D(0,Math.cos(ap),-Math.sin(ap),_b);this.aim('ab'+i,q0,_d,_b);J['ab'+i].copy(q0);if(i==0){_ab0.copy(_d)}if(i==1)_ab0.add(_d);if(i==2)_ab0.add(_d).normalize();q0.addScaledVector(_d,-ABL*S)}J.tip.copy(q0);
    /* 앞다리 */
    const fq=_fq.setFromAxisAngle(Y,py*.85).premultiply(Q);
    for(let i=0;i<2;i++){const s=i?-1:1,n=i?'R':'L',o=i*4;let a1=c[o],a2=c[o+1],a3=c[o+2],yw=c[o+3]*DEG;
      const sh=J['sh'+n].copy(pb).addScaledVector(pd,PROL*.76*S).addScaledVector(pu,-.055*S);_x.crossVectors(pu,pd);sh.addScaledVector(_x,s*.10*S);
      const g=this.clap[n];if(g&&g.w>0){ // 목표를 넓적다리와 종아리 사이에 끼운다
        _b.subVectors(g.p,sh).applyQuaternion(_q.copy(fq).invert()).divideScalar(S);const yy2=Math.atan2(s*_b.x,_b.z),h=Math.hypot(_b.x,_b.z)*(Math.abs(yy2)>1.6?-1:1),r=clamp(Math.hypot(h,_b.y),.2,COX+.58),b0=Math.atan2(_b.y,h);
        const ca=clamp((COX*COX+r*r-.6*.6)/(2*COX*r),-1,1),cb=clamp((.36+r*r-COX*COX)/(1.2*r),-1,1);const w=g.w;a1=lerp(a1,(b0-Math.acos(ca))/DEG,w);const t2=(b0+Math.acos(cb))/DEG;a3=lerp(a3,t2-lerp(28,148,g.close),w);a2=lerp(a2,t2+9,w);yw=lerp(yw,clamp(yy2,-.9,1.5),w)}
      const dir=(a,o)=>{a*=DEG;return o.set(s*Math.cos(a)*Math.sin(yw),Math.sin(a),Math.cos(a)*Math.cos(yw)).applyQuaternion(fq)};
      dir(a1,_d);dir(a1+90,_b);this.aim('cox'+n,sh,_d,_b);const el=J['el'+n].copy(sh).addScaledVector(_d,COX*S);
      dir(a2,_d);dir(a2+90,_b);this.aim('fem'+n,el,_d,_b);const kn=J['kn'+n].copy(el).addScaledVector(_d,FEM*S);J['grip'+n].copy(el).addScaledVector(_d,.58*S).addScaledVector(_b,-.15*S);
      dir(a3,_d);dir(a3+90,_b);this.aim('tib'+n,kn,_d,_b);const tp=J['tp'+n].copy(kn).addScaledVector(_d,(TIB+.1)*S);
      const fold=smooth(70,140,a2-a3);dir(lerp(a3+10,a3+66,fold),_d);dir(a3+150,_b);this.aim('tar'+n,_c.copy(kn).addScaledVector(_a.subVectors(tp,kn).normalize(),TIB*.97*S),_d,_b)}
    J.grip.addVectors(J.gripL,J.gripR).multiplyScalar(.5);
    /* 걷는 다리 */
    for(const f of this.feet){const l=f.l,i=f.i,hip=L2(l.s*.13,-.085,l.z-.02,J.hip[i]);
      if(this.flying){const k=smooth(4,-6,this.vy);const tx=l.s*lerp(.72,1.05,k),ty=-lerp(.62,.98,k),tz=i<2?lerp(.05,.75,k):lerp(-1.75,-1.15,k);L2(tx,ty+.04*Math.sin(T*9+i),tz,_a);f.p.lerp(_a,1-Math.exp(-14*dt))}
      if(this.dead){L2(l.s*1.45,-.2,i<2?.9:-1.6,_a);_a.y=height(_a.x,_a.z);f.p.lerp(_a,1-Math.exp(-3*dt))}
      const foot=_ft.copy(f.p);_b.set(foot.x-hip.x,0,foot.z-hip.z).normalize();const kk=f.sw?Math.sin(Math.PI*clamp(f.t)):0;
      const an=J.ank[i].copy(foot).addScaledVector(_b,-.25*S).addScaledVector(Y,(.085+.06*kk)*S);D(l.s*.55,this.dead?.25:1,i<2?.28:-.30,_d);ik2(hip,an,l.a*S,l.b*S,_d,J.knee[i]);const kn=J.knee[i];
      _a.subVectors(kn,hip);this.aim('lf'+i,hip,_a,up);_a.subVectors(an,kn);_x.subVectors(kn,hip).normalize();_d.copy(_x);this.aim('lt'+i,kn,_a,_d);_a.subVectors(foot,an);this.aim('ls'+i,an,_a,Y)}
    /* 날개 */
    const w=c[K.wing],o1=smooth(0,.45,w),o2=smooth(.12,1,w),fl=(this.flying?.20*Math.sin(T*52):w>.5?.035*Math.sin(T*46):0)*o2;
    for(let i=0;i<2;i++){const s=i?-1:1,n=i?'R':'L';const yw=o1*48*DEG+o2*34*DEG,pt=o1*.30+o2*.62+fl;L2(s*.0,.125,-.15,_c);
      // 접었을 때는 배를 따라가고, 펴면 몸 기준으로 벌어진다
      D(-s*Math.sin(yw)*Math.cos(pt),-Math.sin(pt),Math.cos(pt)*Math.cos(yw),_d);_b.copy(_ab0);_d.lerp(_b,1-smooth(0,.25,w)).normalize();const rl=s*(o1*.22+o2*.75);D(Math.sin(rl),Math.cos(rl),0,_b);if(w>.02)_c.addScaledVector(D(s,0,0,_a),.10*o1*S);this.aim('teg'+n,_c,_d,_b);
      for(let k=0;k<6;k++){const u=k/5,y2=lerp(4,lerp(98,4,u),o2)*DEG,p2=lerp(-.02,lerp(.82,.30,u),o2)+fl*.8*(1-u*.6)+.02*Math.sin(T*9+k)*o2;L2(s*.07,.10,-.17,_c);D(-s*Math.sin(y2)*Math.cos(p2),-Math.sin(p2),Math.cos(p2)*Math.cos(y2),_d);D(s*.4,1,-.5,_b);
        this.aim('rib'+n+k,_c,_d,_b,S*lerp(.55,1,o2));if(w<.03){this.bones[ID['rib'+n+k]].matrixWorld.scale(_a.set(.001,.001,.001))}}}
  }
  /* 래그돌과 부딪히는 공들: [점, 반지름] */
  colliders(){const J=this.J,S=this.S,o=this._col??=[...Array(19)].map(()=>({p:V(),r:.3}));let n=0;const a=(p,q,t,r)=>{o[n].p.lerpVectors(p,q,t);o[n++].r=r*S};
    a(J.O,J.neck,.25,.17);a(J.O,J.neck,.62,.15);a(J.O,J.neck,.95,.16);a(J.head,J.head,0,.27);a(J.O,J.ab0,.5,.22);a(J.ab1,J.ab1,0,.31);a(J.ab2,J.ab3,.2,.32);a(J.ab3,J.ab4,.5,.3);a(J.ab4,J.tip,.5,.22);
    for(let i=0;i<4;i++){a(J.ank[i],J.knee[i],.12,.07);a(J.ank[i],J.knee[i],.42,.07)}a(J.knL,J.elL,.4,.10);a(J.knR,J.elR,.4,.10);return o}
}
const aX=V(),aY=V(),aZ=V(),_a=V(),_b=V(),_c=V(),_d=V(),_up=V(),_pd=V(),_pu=V(),_pb=V(),_x=V(),_ft=V(),_ab0=V(),_e=new THREE.Euler(),_q=new THREE.Quaternion(),_hq=new THREE.Quaternion(),_fq=new THREE.Quaternion(),tmpP=new Float32Array(K.NUM),tmpA=new Float32Array(K.NUM);
