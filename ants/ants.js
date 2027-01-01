// 개미 떼: 종류별 행동, 여섯 다리 걸음, 기어오르기, 나뒹굴기. Crowd 와 같은 이름의 함수를 내놓는다
import * as THREE from 'three';
import {clamp,lerp,smooth,damp,wrapA,TAU,rng} from '../src/util.js';
import {height,ARENA} from '../src/terrain.js';
import {KIND,TW,AntDraw} from './model.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),Q4=()=>new THREE.Quaternion();
/* 물결마다 나오는 개미 */
export const WAVES=[{worker:65,honey:1},{worker:36,soldier:6,honey:2},{worker:34,acid:14,soldier:4,honey:2},{worker:24,wing:16,acid:6,soldier:4,honey:2},{worker:20,soldier:8,acid:10,wing:10,honey:3},{queen:1,worker:18,soldier:6,acid:6,wing:2}];
export const N=WAVES.reduce((a,w)=>a+Object.values(w).reduce((x,y)=>x+y,0),0);
export const NESTS=[.35,2.5,4.55].map(a=>({x:Math.sin(a)*27.6,z:Math.cos(a)*27.6,a}));
/* ───── 개미가 딛는 땅: 지형 + 개미굴 둔덕 + 쓰러진 개미 */
const GS=76,GC=.25,GN=GS/GC+1,G0=new Float32Array(GN*GN);
export const mound=(x,z)=>{let h=0;for(const n of NESTS){const d=Math.hypot(x-n.x,z-n.z);h+=1.15*smooth(3.3,.55,d)*(1+.10*Math.sin(Math.atan2(x-n.x,z-n.z)*5+n.a*9))-.95*smooth(.62,.12,d)}return h};
for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){const x=i*GC-GS/2,z=j*GC-GS/2;G0[j*GN+i]=height(x,z)+mound(x,z)}
const GH=G0.slice();
export function gh(x,z){let u=(x+GS/2)/GC,v=(z+GS/2)/GC;u=clamp(u,0,GN-1.01);v=clamp(v,0,GN-1.01);const i=u|0,j=v|0,a=u-i,b=v-j,o=j*GN+i;return(GH[o]*(1-a)+GH[o+1]*a)*(1-b)+(GH[o+GN]*(1-a)+GH[o+GN+1]*a)*b}
const bump=(x,z,r,h)=>{const c=Math.ceil(r/GC),I=Math.round((x+GS/2)/GC),J=Math.round((z+GS/2)/GC);for(let j=J-c;j<=J+c;j++)for(let i=I-c;i<=I+c;i++)if(i>=0&&j>=0&&i<GN&&j<GN)GH[j*GN+i]+=h*smooth(r,r*.25,Math.hypot(i*GC-GS/2-x,j*GC-GS/2-z))};

/* 난이도: 다음 물결이 나오는 남은 수, 한꺼번에 덤비는 수, 피해량, 한 마리 잡을 때 회복 */
export const TUNE={next:58,last:26,cap:24,capw:1,heal:.2,sol:1.7,bite:.42,acid:.9,queen:6,wing:.8,cling:.2};
const GRP=[0,1,1,0,0,1],UP=V(0,1,0),_a=V(),_b=V(),_c=V(),_d=V(),_n=V(),_t=V(),_f=V(),_q=Q4(),_q2=Q4(),_e=new THREE.Euler();
/* 앞(f)과 위(u)로 회전을 만든다 */
const basis=(f,u,q)=>{_t.crossVectors(u,f).normalize();_b.crossVectors(f,_t);const a=_t.x,b=_t.y,c=_t.z,d=_b.x,e=_b.y,g=_b.z,h=f.x,i=f.y,j=f.z,t=a+e+j;let s;if(t>0){s=.5/Math.sqrt(t+1);return q.set((g-i)*s,(h-c)*s,(b-d)*s,.25/s)}if(a>e&&a>j){s=2*Math.sqrt(Math.max(1e-6,1+a-e-j));return q.set(.25*s,(d+b)/s,(h+c)/s,(g-i)/s)}if(e>j){s=2*Math.sqrt(Math.max(1e-6,1+e-a-j));return q.set((d+b)/s,.25*s,(i+g)/s,(h-c)/s)}s=2*Math.sqrt(Math.max(1e-6,1+j-a-e));return q.set((h+c)/s,(i+g)/s,.25*s,(b-d)/s)};
const ACID=[.62,.66,.16],HONEY=[.80,.27,.02];

export class Ants{
  constructor(){this.R=rng(11);this.men=[];this.events=[];this.time=0;this.alive=N;this.grid=new Map();this.glob=[];
    this.tex=new THREE.DataTexture(new Float32Array(TW*N*4),TW,N,THREE.RGBAFormat,THREE.FloatType);this.tex.needsUpdate=true;
    WAVES.forEach((w,wi)=>{const L=[];for(const k in w)for(let i=0;i<w[k];i++)L.push(k);if(wi!=5)for(let i=L.length-1;i>0;i--){const j=Math.floor(this.R()*(i+1));[L[i],L[j]]=[L[j],L[i]]}
      for(const k of L){const K=KIND[k],R=this.R;this.men.push({i:this.men.length,K,k,wave:wi,P:new Float32Array(45),Q:new Float32Array(45),F:new Float32Array(18),F0:new Float32Array(18),sw:new Float32Array(6).fill(-1),sd:new Float32Array(6).fill(.1),p:V(),q:Q4(),v:V(),av:V(),n:V(0,1,0),off:V(),s:K.s*(k=='queen'?1:.88+R()*.26),seed:R(),side:R()<.5?1:-1})}});
    this.queen=this.men.find(m=>m.k=='queen');this.reset()}
  /* 화면에 올릴 것들 */
  attach(scene){const cnt={};for(const m of this.men)cnt[m.k]=(cnt[m.k]||0)+1;this.draw={};for(const k in cnt)this.draw[k]=new AntDraw(scene,this.tex,KIND[k],cnt[k]);
    const g=new THREE.IcosahedronGeometry(1,2);this.gm=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({roughness:.08,metalness:0,emissive:0x181400,transparent:true,opacity:.9}),90);this.gm.frustumCulled=false;this.gm.castShadow=true;for(let i=0;i<90;i++)this.gm.setColorAt(i,new THREE.Color(1,1,1));this.gm.count=0;scene.add(this.gm)}
  reset(){GH.set(G0);const R=this.R;this.alive=N;this.wave=0;this.nq=[];this.spT=0;this.glob.length=0;this.events.length=0;
    for(const m of this.men){m.hp=m.K.hp;m.ko=false;m.sleep=0;m.pin=null;m.go=false;m.thrown=false;m.t=0;m.cool=1+R()*3;m.tmr=R()*2;m.ang=R()*TAU;m.rad=6+R()*6;m.sp=m.K.sp*(.88+R()*.24);m.vx=m.vz=0;m.wy=0;m.ph=R();m.hy=m.hp2=0;m.md=.1;m.gb=0;m.gy=0;m.flash=0;m.inv=0;m.curl=0;m.wg=0;m.alt=0;m.bumped=0;m.acc=0;m.hyT=0;m.sw.fill(-1);m.st='nest';m.v.set(0,0,0);m.av.set(0,0,0);m.p.set(0,-20,0);m.x=m.z=900;m.yaw=0;m.glow=0;m.cl=null;m.still=0;m.off.set(0,0,0);this.sync(m)}
    let i=0;const F=this.men.filter(m=>m.wave==0);for(const m of F){const a=Math.floor(i/11)*TAU/6+R()*.85,r=13+R()*12;i++;this.place(m,Math.sin(a)*r,Math.cos(a)*r,a+Math.PI);m.st='stand';m.tmr=.3+R()*1.6}}
  place(m,x,z,yaw){m.x=x;m.z=z;m.yaw=yaw;m.p.set(x,gh(x,z)+m.K.h*m.s,z);m.q.setFromAxisAngle(UP,yaw);m.n.set(0,1,0);const c=Math.cos(yaw),s=Math.sin(yaw);m.K.home.forEach(([hx,hz],L)=>{const X=x+(hx*c+hz*s)*m.s,Z=z+(-hx*s+hz*c)*m.s;m.F.set([X,gh(X,Z),Z],L*3)});m.sw.fill(-1);this.sync(m)}
  sync(m){const P=m.P,Q=m.Q,p=m.p;for(let k=0;k<12;k+=3){P[k]=p.x;P[k+1]=p.y;P[k+2]=p.z}_a.set(0,0,.22*m.s).applyQuaternion(m.q).add(p);P[12]=_a.x;P[13]=_a.y;P[14]=_a.z;Q[0]=p.x;Q[1]=p.y;Q[2]=p.z}
  center(m,o){return o.copy(m.p)}
  isUp(m){return !m.ko&&m.st!='rag'&&m.st!='cling'&&m.st!='held'&&m.st!='nest'}
  field(){let n=0;for(const m of this.men)if(!m.ko&&m.st!='nest')n++;return n}

  /* ───── 맞았을 때 */
  hit(m,dx,dy,dz,pow,dmg,spin=.5,src='mantis'){
    if(m.st=='nest')return;const K=m.K,R=this.R,big=m.k=='queen',own=src=='throw';
    if(big&&!m.ko){if(m.inv>0)return;m.inv=.2;m.flash=.4;m.v.x+=dx*pow*.10;m.v.z+=dz*pow*.10;this.hurt(m,dmg);if(!m.ko){m.acc+=dmg;if(m.acc>190&&m.st!='stagger'){m.acc=0;m.st='stagger';m.t=0}return}pow*=.45}
    else if(!m.ko){if(!own&&m.inv>0)return;m.inv=.12;m.flash=.3;
      if(!own&&K.m>2&&dmg<m.hp&&pow/K.m<5.5&&this.isUp(m)){this.hurt(m,dmg);m.st='stagger';m.t=0;m.v.set(dx,0,dz).multiplyScalar(pow/K.m*1.1);return}}
    const k=own?1:1/Math.pow(K.m,.55);if(!m.ko)this.hurt(m,dmg,true);this.toRag(m);m.v.multiplyScalar(own?0:.3);m.v.x+=dx*pow*k*1.05;m.v.y+=own&&pow>15?this.loft(m,dx,dz,pow*1.05):dy*pow*k*1.1+1.2;m.v.z+=dz*pow*k*1.05;
    const w=(2+pow*.75)*(.5+spin*.6)/Math.sqrt(m.s);m.av.set(dz*w+(R()-.5)*w,(R()-.5)*w*1.2,-dx*w+(R()-.5)*w)}
  /* 던진 개미가 앞쪽 무리에 꽂히도록 높이를 맞춘다 */
  loft(m,dx,dz,v){let D=12,Y=.3;let b=1e9;for(const o of this.men)if(o!==m&&this.isUp(o)){const x=o.p.x-m.p.x,z=o.p.z-m.p.z,d=x*dx+z*dz,q=Math.abs(x*dz-z*dx);if(d>1.5&&d<20&&q<1.1&&d+q*3<b){b=d+q*3;D=d;Y=o.p.y-gh(o.p.x,o.p.z)+.1}}const t=Math.max(.12,(D-.5)/v),y=gh(m.p.x+dx*D,m.p.z+dz*D)+Y;return clamp((y-m.p.y)/t+7*t,-14,4)}
  toRag(m){if(m.bumped)this.unbump(m);if(m.st=='fly'||m.st=='dive')m.v.set(m.vx,0,m.vz);m.st='rag';m.t=0;m.sleep=0;m.pin=null;m.go=false;m.cl=null}
  hurt(m,d){if(m.ko)return;m.hp-=d;if(m.hp<=0){m.ko=true;m.hp=0;this.alive--;this.events.push({n:'ko',m});if(this.game)this.game.hp+=TUNE.heal-.4;if(m.k=='honey')this.honey(m);if(m.k=='queen')this.onQueen?.()}}
  honey(m){const R=this.R;for(let i=0;i<16;i++){const a=R()*TAU,v=1.5+R()*3.5;this.glob.push({p:m.p.clone(),v:V(Math.sin(a)*v,2.5+R()*4,Math.cos(a)*v),r:.05+R()*.09,t:0,c:HONEY,h:1})}for(let i=0;i<5;i++)this.fx?.puff(m.p.x,m.p.y,m.p.z,{vx:(R()-.5)*3,vy:1+R(),vz:(R()-.5)*3,s:.5,g:1.3,l:.7,a:.3,c:[.95,.5,.1]});this.onHoney?.(m)}
  unbump(m){bump(m.bx,m.bz,.5*m.s,-m.bumped);m.bumped=0}
  hold(m,mt){this.toRag(m);m.st='held';m.pin=1}

  /* ───── 여섯 다리 걸음: 디딘 발은 땅에 고정, 세 발씩 번갈아 */
  gait(m,dt,lift=1){
    const s=m.s,K=m.K,spd=Math.hypot(m.vx,m.vz),eff=spd+Math.abs(m.wy)*.33*s,c=Math.cos(m.yaw),n=Math.sin(m.yaw),stride=s*lerp(.34,.98,smooth(.1,4.6,eff/Math.sqrt(s))),duty=.56,cyc=stride/Math.max(eff,.25),swT=clamp(cyc*(1-duty),.055,.26),P0=m.ph,F=m.F,mv=eff>.14;
    if(mv){m.ph=(m.ph+dt/cyc)%1;m.still=0}else m.still+=dt;
    let sA=0,sB=0;for(let L=0;L<6;L++)if(m.sw[L]>=0)GRP[L]?sB++:sA++;
    for(let L=0;L<6;L++){const g=GRP[L],k=L*3,h=K.home[L];let hx=h[0]*s,hz=h[1]*s;
      if(m.sw[L]<0){const X=m.x+hx*c+hz*n,Z=m.z-hx*n+hz*c,dev=Math.hypot(X-F[k],Z-F[k+2]),a=(P0+g*.5)%1,b=(m.ph+g*.5)%1;let go=false;if(mv){if(b<a)go=true;else if(dev>.40*s+.2*stride&&(g?sA:sB)<3)go=true}else if(dev>.075*s&&!(g?sA:sB))go=true;
        if(go){m.sw[L]=0;m.sd[L]=mv?swT:.13+.05*Math.sqrt(s);m.F0[k]=F[k];m.F0[k+1]=F[k+1];m.F0[k+2]=F[k+2];g?sB++:sA++}}
      if(m.sw[L]>=0){const u=m.sw[L]=Math.min(1,m.sw[L]+dt/m.sd[L]),T=(1-u)*m.sd[L]+(mv?.5*duty*cyc:0),a=m.yaw+m.wy*T,ca=Math.cos(a),sa=Math.sin(a),X=m.x+hx*ca+hz*sa+m.vx*T,Z=m.z-hx*sa+hz*ca+m.vz*T,Y=gh(X,Z),e=u*u*(3-2*u);
        F[k]=lerp(m.F0[k],X,e);F[k+2]=lerp(m.F0[k+2],Z,e);F[k+1]=lerp(m.F0[k+1],Y,e)+Math.sin(Math.PI*Math.pow(u,.8))*(.05+.05*Math.min(1,spd/3))*s*lift;if(u>=1)m.sw[L]=-1}}
  }
  /* 땅에 선 몸: 발밑 기울기를 따르고 걸음에 맞춰 조금 흔들린다 */
  stand(m,dt,o={}){const s=m.s,c=Math.cos(m.yaw),n=Math.sin(m.yaw),x=m.x,z=m.z,l=.3*s,w=.24*s,f=gh(x+n*l,z+c*l),b=gh(x-n*l,z-c*l),r=gh(x+c*w,z-n*w),q=gh(x-c*w,z+n*w),spd=Math.hypot(m.vx,m.vz),mv=smooth(.1,1.5,spd);
    _n.set(0,1,0);_n.x=(b-f)/(2*l)*n+(q-r)/(2*w)*c;_n.z=(b-f)/(2*l)*c-(q-r)/(2*w)*n;_n.normalize();const k=1-Math.exp(-11*dt);m.n.lerp(_n,k).normalize();_f.set(n,0,c).addScaledVector(m.n,-(n*m.n.x+c*m.n.z)).normalize();basis(_f,m.n,_q);
    const a=m.ph*TAU;_e.set(-(o.pit||0)+.03*mv*Math.sin(a*2),.045*mv*Math.sin(a),.05*mv*Math.sin(a+.6));_q.multiply(_q2.setFromEuler(_e));m.q.slerp(_q,1-Math.exp(-20*dt));
    const y=Math.max((f+b+r+q)/4,gh(x,z)-.05*s)+m.K.h*s*(o.h||1)+(.008*Math.sin(a*2)*mv+.006*Math.sin(this.time*2.3+m.seed*9)*(1-mv))*s;m.p.x=x;m.p.z=z;m.p.y=m.yy===undefined||Math.abs(m.yy-y)>1?y:damp(m.yy,y,16,dt);m.yy=m.p.y;m.gy=damp(m.gy,-.10*mv*Math.sin(a)-clamp(m.wy*.05,-.3,.3),10,dt)}
  /* 머리·더듬이·턱·배의 기본 움직임 */
  face(m,dt,tx,ty,tz,md=.12,gb=0){const d=Math.hypot(tx-m.p.x,tz-m.p.z);let y=clamp(wrapA(Math.atan2(tx-m.p.x,tz-m.p.z)-m.yaw),-.75,.75)*.8,p=clamp(-Math.atan2(ty-m.p.y,d),-.6,.35)*.7;const T=this.time,q=m.seed*40;if(m.still>.1||d>12){y=y*.5+.28*Math.sin(T*1.7+q)*Math.sin(T*.6+q);p+=.1*Math.sin(T*2.2+q)}m.hy=damp(m.hy,y,8,dt);m.hp2=damp(m.hp2,p,8,dt);m.md=damp(m.md,md,16,dt);m.gb=damp(m.gb,gb,9,dt)}

  /* ───── 나뒹구는 몸: 머리·가슴·배 세 공이 땅에 부딪힌다 */
  rag(m,dt){const s=m.s,K=m.K,v=m.v,w=m.av,p=m.p,I=.075*s*s;v.y-=14*dt;p.addScaledVector(v,dt);const wl=w.length();if(wl>1e-4){if(wl>26)w.multiplyScalar(26/wl);_q.setFromAxisAngle(_a.copy(w).divideScalar(wl),Math.min(wl,26)*dt);m.q.premultiply(_q).normalize()}
    let gr=0,up=0;const O=[0,0,.25*K.hk,.085*K.hk,0,-.01,0,.07,0,-.01,-.20-.17*K.gk[2],.108*K.gk[0],.15,-.07,.02,.03,-.15,-.07,.02,.03];
    for(let i=0;i<20;i+=4){_a.set(O[i],O[i+1],O[i+2]).multiplyScalar(s).applyQuaternion(m.q);const r=O[i+3]*s,X=p.x+_a.x,Z=p.z+_a.z,pen=gh(X,Z)+r-(p.y+_a.y);if(pen<=0)continue;gr++;up=Math.max(up,pen);_a.y-=r;
      _b.crossVectors(w,_a).add(v);const vn=_b.y;if(vn<0){if(vn<-3.2)m.thud=Math.max(m.thud||0,-vn);const rn=_a.x*_a.x+_a.z*_a.z,j=-(1+(vn<-2?.22:0))*vn/(1+rn/I);v.y+=j;w.x-=_a.z*j/I;w.z+=_a.x*j/I;
        const vt=Math.hypot(_b.x,_b.z);if(vt>1e-3){const jt=Math.min(vt/(1+_a.lengthSq()/I),.65*j+.02),jx=-_b.x/vt*jt,jz=-_b.z/vt*jt;v.x+=jx;v.z+=jz;w.x+=_a.y*jz/I;w.y+=(_a.z*jx-_a.x*jz)/I;w.z-=_a.y*jx/I}}}
    p.y+=up*.7;if(gr){const k=Math.exp(-3.2*dt),e=Math.exp(-5*dt);v.x*=k;v.z*=k;w.multiplyScalar(e)}else w.multiplyScalar(Math.exp(-.5*dt));
    const r=Math.hypot(p.x,p.z),mr=ARENA+3;if(r>mr){p.x*=mr/r;p.z*=mr/r}m.x=p.x;m.z=p.z;m.gr=gr;m.mv=v.length()+wl*.2*s}
  /* 공중·뒤집힌 몸의 다리: 산 개미는 허우적, 죽은 개미는 오므린다 */
  flail(m,dt,rate=30,amp=1){const T=this.time,c=m.curl=damp(m.curl,m.ko?1:0,4,dt),k=1-Math.exp(-rate*dt),F=m.F,s=m.s;for(let L=0;L<6;L++){const h=m.K.home[L],q=L*1.9+m.seed*20,a=(1-c)*amp;_a.set(h[0]*lerp(.95,.40,c)*(1+.16*a*Math.sin(T*17+q)),lerp(-.09,-.205,c)+.07*a*Math.sin(T*21+q*1.3),h[1]*lerp(.9,.42,c)+.09*a*Math.sin(T*15+q*.7)).multiplyScalar(s).applyQuaternion(m.q).add(m.p);const i=L*3;F[i]+=(_a.x-F[i])*k;F[i+1]+=(_a.y-F[i+1])*k;F[i+2]+=(_a.z-F[i+2])*k;if(m.st=='rag'){const y=gh(F[i],F[i+2])+.01;if(F[i+1]<y)F[i+1]=y}}
    m.md=damp(m.md,m.ko?.25:.3+.3*Math.sin(T*9+m.seed*9),8,dt);m.gb=damp(m.gb,m.ko?-.55:.25*Math.sin(T*7+m.seed*7),6,dt);m.hp2=damp(m.hp2,m.ko?.35:0,5,dt);m.hy=damp(m.hy,0,5,dt)}

  /* ───── 사마귀 몸을 기어오른다: 발끝 → 무릎 → 몸통 */
  path(m,mt,k,o){const J=mt.J,l=m.cl.leg;if(k<=0)return o.copy(mt.feet[l].p);if(k==1)return o.copy(J.ank[l]);if(k==2)return o.copy(J.knee[l]);if(k==3)return o.copy(J.hip[l]);if(l<2)return k==4?o.lerpVectors(J.O,J.neck,.18):k==5?o.lerpVectors(J.O,J.neck,.6):o.lerpVectors(J.O,J.neck,.96);return o.copy(J['ab'+Math.min(4,k-3)])}
  climb(m,dt,mt,play){const c=m.cl,S=mt.S,s=m.s,RD=c.leg<2?[.03,.045,.055,.13,.23,.15,.14]:[.03,.045,.055,.13,.24,.31,.32,.28],mx=RD.length-1;
    const i=Math.min(mx-1,Math.floor(c.u)),a=this.path(m,mt,i,_a),b=this.path(m,mt,i+1,_c),f=c.u-i,r=lerp(RD[i],RD[i+1],f)*S,len=Math.max(.2,a.distanceTo(b));_d.subVectors(b,a).divideScalar(len);
    const on=c.u<c.to;let sp=0;if(on){sp=1.9*(.7+.5*m.seed);c.u=Math.min(c.to,c.u+sp*dt/len)}
    // 바깥쪽과 위쪽을 섞어 붙을 면을 정한다
    const body=smooth(2.7,3.4,c.u),cy=Math.cos(mt.yaw),sy=Math.sin(mt.yaw),sd=c.leg&1?-1:1;_n.set(cy*sd,0,-sy*sd).multiplyScalar(lerp(.55,Math.sin(c.phi)*1.25,body));_n.y+=lerp(.75,Math.max(.15,Math.cos(c.phi)),body);_n.addScaledVector(_d,-_n.dot(_d)).normalize();
    _t.crossVectors(_n,_d);if(body<1){const ph=c.phi*(1-body)*.9;_n.multiplyScalar(Math.cos(ph)).addScaledVector(_t,Math.sin(ph)).normalize();_t.crossVectors(_n,_d)}
    const ax=_f.lerpVectors(a,b,f),ht=.125*s;m.ph=(m.ph+dt*(on?sp/(.7*s):0))%1;const bt=on?0:Math.sin(this.time*9+m.seed*20),T=new THREE.Vector3().copy(_t),D=new THREE.Vector3().copy(_d),Nn=new THREE.Vector3().copy(_n),A=new THREE.Vector3().copy(ax);
    m.off.multiplyScalar(Math.exp(-9*dt));m.p.copy(A).addScaledVector(Nn,r+ht).add(m.off);basis(D,Nn,_q);_q.multiply(_q2.setFromEuler(_e.set(on?0:.16+.05*bt,.05*Math.sin(m.ph*TAU),0)));m.q.slerp(_q,1-Math.exp(-14*dt));
    const w=smooth(0,.3,m.t);for(let L=0;L<6;L++){const h=m.K.home[L],k=L*3,lp=(m.ph+GRP[L]*.5)%1,sw=lp<.45,z=h[1]*.9+(on?(sw?lerp(-.13,.13,lp/.45):lerp(.13,-.13,(lp-.45)/.55)):0),th=clamp(h[0]*.72*s/(r+.03),-2,2);_b.copy(A).addScaledVector(D,z*s).addScaledVector(Nn,r*Math.cos(th)+(on&&sw?.05*s*Math.sin(Math.PI*lp/.45):0)).addScaledVector(T,(r+.02)*Math.sin(th)).addScaledVector(m.off,.5);m.F[k]=lerp(m.F[k],_b.x,w);m.F[k+1]=lerp(m.F[k+1],_b.y,w);m.F[k+2]=lerp(m.F[k+2],_b.z,w)}
    m.hp2=damp(m.hp2,on?0:.35+.12*bt,10,dt);m.hy=damp(m.hy,on?0:.15*Math.sin(this.time*3+m.seed*9),6,dt);m.md=damp(m.md,on?.2:.3+.3*bt,14,dt);m.gb=damp(m.gb,on?0:-.1,6,dt);m.gy=.08*Math.sin(m.ph*TAU);
    m.x=m.p.x;m.z=m.p.z;if(!on&&play)this.game.hp-=dt*TUNE.cling;c.tm-=dt;if(c.tm<0||mt.dead&&m.t>1.5){this.toRag(m);m.v.copy(Nn).multiplyScalar(1.6)}}

  /* ───── 산(개미산) 방울과 꿀방울 */
  spit(m,mt,sp=12,sc=1,spread=.35){const R=this.R,p=_a.set(0,-.10,.30).multiplyScalar(m.s).applyQuaternion(m.q).add(m.p).clone(),t=V(mt.J.O.x+mt.vel.x*.35+(R()-.5)*spread*2,mt.J.O.y-.1,mt.J.O.z+mt.vel.z*.35+(R()-.5)*spread*2),d=Math.hypot(t.x-p.x,t.z-p.z),T=Math.max(.28,d/sp),v=t.sub(p).divideScalar(T);v.y+=.5*13*T;this.glob.push({p,v,r:.10*sc,t:0,c:ACID,d:TUNE.acid*sc});this.sfx?.('spit',m);for(let i=0;i<3;i++)this.fx?.puff(p.x,p.y,p.z,{vx:v.x*.15,vy:.6,vz:v.z*.15,s:.25,g:1.6,l:.5,a:.25,c:ACID})}
  globs(dt,mt,cols,play){const L=this.glob,R=this.R;for(let i=L.length-1;i>=0;i--){const g=L[i];g.t+=dt;g.v.y-=13*dt;g.p.addScaledVector(g.v,dt);let die=g.t>4;
      if(!g.h){if(R()<dt*26)this.fx?.puff(g.p.x,g.p.y,g.p.z,{s:.16,g:1.2,l:.4,a:.22,c:ACID});for(const c of cols)if(g.p.distanceToSquared(c.p)<(c.r+g.r+.08)**2){die=true;if(play){this.game.damage(g.d);this.sfx?.('sizzle')}for(let k=0;k<6;k++)this.fx?.puff(g.p.x,g.p.y,g.p.z,{vx:(R()-.5)*2.5,vy:.5+R()*1.4,vz:(R()-.5)*2.5,s:.3,g:1.8,l:.8,a:.35,c:ACID});break}}
      if(g.p.y<gh(g.p.x,g.p.z)+g.r*.4){if(g.h){g.v.set(0,0,0);g.p.y=gh(g.p.x,g.p.z)+g.r*.35;g.fl=1}else{die=true;for(let k=0;k<4;k++)this.fx?.puff(g.p.x,g.p.y+.08,g.p.z,{vx:(R()-.5)*2,vy:.3+R()*.8,vz:(R()-.5)*2,s:.3,g:1.7,l:.9,a:.28,c:ACID})}}
      if(die)L.splice(i,1)}
    if(L.length>90)L.splice(0,L.length-90);const M=_M;if(!this.gm)return;L.forEach((g,i)=>{const k=g.h?smooth(4,3,g.t):1,l=g.fl?.45:1;M.compose(g.p,_q.identity(),_a.set(g.r*k*(g.fl?1.35:1),g.r*k*l,g.r*k*(g.fl?1.35:1)));this.gm.setMatrixAt(i,M);this.gm.setColorAt(i,_C.setRGB(...g.c))});this.gm.count=L.length;this.gm.instanceMatrix.needsUpdate=true;this.gm.instanceColor.needsUpdate=true}

  /* ───── 무리 불러내기 */
  direct(dt){if(this.nq.length){this.spT-=dt;while(this.spT<0&&this.nq.length){this.spT+=.11;const m=this.nq.shift(),n=NESTS[(this.nq.length+m.i)%3],b=m.k=='queen'?NESTS[0]:n;const a=Math.atan2(-b.x,-b.z)+(this.R()-.5)*1.5;this.place(m,b.x+Math.sin(a)*.1,b.z+Math.cos(a)*.1,a);m.st='emerge';m.t=0;m.ang=Math.atan2(b.x,b.z)+(this.R()-.5);m.yy=undefined;if(m.k=='queen'){m.t=-1;this.onQueen?.()}}}
    else if(this.wave<WAVES.length-1&&this.field()<=(this.wave<4?TUNE.next:TUNE.last)){this.wave++;this.nq=this.men.filter(m=>m.wave==this.wave);this.spT=this.wave==5?1.2:.2;this.onWave?.(this.wave)}}

  update(dt,mt,play){
    this.time+=dt;const R=this.R,S=mt.S,mp=mt.J.O,cols=mt.colliders();if(play)this.direct(dt);let atk=0,cl=0,aim=0;const g=this.grid;g.clear();
    for(const m of this.men){if(m.ko||m.st=='nest')continue;if(m.go||m.st=='bite')atk++;if(m.st=='cling')cl++;if(m.st=='aim')aim++;if(this.isUp(m)&&m.st!='fly'&&m.st!='dive'){const k=Math.floor(m.x/1.2)*4096+Math.floor(m.z/1.2);let c=g.get(k);if(!c)g.set(k,c=[]);c.push(m)}}
    this.cnt={atk,cl,aim};const cap=mt.dead?0:TUNE.cap+this.wave*TUNE.capw,act=[];
    for(const e of mt.events)if(e.n=='step'&&e.v>1.5&&play)for(const m of this.men)if(m.K.m<1.5&&this.isUp(m)&&m.st!='fly'&&m.st!='dive'&&Math.hypot(m.x-e.p.x,m.z-e.p.z)<.40)this.hit(m,mt.vel.x*.1,.2,mt.vel.z*.1,2.5,20,.5,'step');
    for(const m of this.men){if(m.st=='nest')continue;m.t+=dt;m.inv-=dt;m.cool-=dt;m.flash*=Math.exp(-11*dt);
      if(m.st=='rag'){act.push(m);continue}
      if(m.st=='held'){const J=mt.J;_a.subVectors(J.gripL,J.gripR);_a.y*=.4;_a.normalize();_d.set(0,1,0).addScaledVector(mt.fwd||_c.set(Math.sin(mt.yaw),0,Math.cos(mt.yaw)),.25);_d.addScaledVector(_a,-_d.dot(_a)).normalize();_f.copy(_a);_c.copy(_d);basis(_f,_c,_q);_q.multiply(_q2.setFromEuler(_e.set(.10*Math.sin(this.time*13+m.seed*9),.12*Math.sin(this.time*10),0)));m.q.slerp(_q,1-Math.exp(-16*dt));m.p.lerp(J.grip,1-Math.exp(-40*dt));m.x=m.p.x;m.z=m.p.z;this.flail(m,dt,45,1.3);this.sync(m);continue}
      if(m.st=='cling'){this.climb(m,dt,mt,play);this.sync(m);continue}
      if(m.k=='queen')this.reign(m,dt,mt,play);else if(m.k=='wing'&&m.st!='emerge'&&m.st!='up')this.flyer(m,dt,mt,play);else this.walker(m,dt,mt,play,cap,mp);
      this.sync(m)}
    const h=dt>.021?dt/2:dt;for(const m of act){if(m.ko&&m.sleep>.5){const dv=(m.P[1]-m.Q[1]);if(dv==0&&m.P[0]==m.Q[0])continue;this.unb(m);m.sleep=0}
      const ix=(m.P[0]-m.Q[0])*60,iy=(m.P[1]-m.Q[1])*60,iz=(m.P[2]-m.Q[2])*60;if(ix||iy||iz){if(m.bumped)this.unbump(m);m.v.x+=ix*1.5;m.v.y+=iy*1.8;m.v.z+=iz*1.5;m.av.set(iz*4,(R()-.5)*3,-ix*4)}
      for(let t=0;t<dt-1e-6;t+=h)this.rag(m,h);this.flail(m,dt);if(m.k=='wing')m.wg=damp(m.wg,m.ko?.35:.8,3,dt);
      if(m.thud){if(m.thud>3.5)this.events.push({n:'thud',m,v:m.thud*.8*Math.min(1.3,m.s/1.4)});if(m.thud>8&&!m.ko)this.hurt(m,(m.thud-8)*6);m.thud=0}
      const sp=m.v.length();if(sp>5&&m.t>.03&&m.t<2)for(const o of this.men)if(o!==m&&o.inv<=0&&this.isUp(o)){const x=o.p.x-m.p.x,y=o.p.y-m.p.y,z=o.p.z-m.p.z,r=(m.thrown?.52:.34)*(m.s+o.s);if(x*x+y*y+z*z<r*r){const q=Math.hypot(m.v.x,m.v.z)||1;this.hit(o,m.v.x/q,.35,m.v.z/q,Math.min(9,sp*.6),m.thrown?60:12,.8,'body');this.events.push({n:'bump',m:o,v:sp});if(o.K.m>2){m.v.x*=-.3;m.v.z*=-.3}}}
      if(m.gr&&m.mv<.35)m.sleep+=dt;else m.sleep=Math.max(0,m.sleep-dt);
      if(m.ko){if(m.sleep>.5&&!m.bumped&&m.k!='queen'){m.bx=m.p.x;m.bz=m.p.z;m.bumped=.17*m.s;bump(m.bx,m.bz,.5*m.s,m.bumped);m.v.set(0,0,0);m.av.set(0,0,0)}}
      else if(m.sleep>.12+m.seed*.5||m.t>4&&m.gr){m.st='up';m.t=0;m.thrown=false;_a.set(0,0,1).applyQuaternion(m.q);m.yaw=Math.atan2(_a.x,_a.z);m.q0=m.q.clone();m.y0=m.p.y;m.vx=m.vz=m.wy=0;m.go=false}
      this.sync(m)}
    this.globs(dt,mt,cols,play)}
  unb(m){if(m.bumped)this.unbump(m)}

  /* ───── 걷는 개미의 판단 */
  walker(m,dt,mt,play,cap,mp){const R=this.R,S=mt.S,k=m.k,dx=mp.x-m.x,dz=mp.z-m.z,d=Math.hypot(dx,dz)||1e-3,sol=k=='soldier';let wx=0,wz=0,fc=null,md=.10,gb=0,pit=0,hh=1,ty=mp.y;
    if(mt.dead&&m.st!='up'&&m.st!='emerge'&&m.st!='stand'&&m.st!='ring'){m.st='ring';m.go=false}
    switch(m.st){
      case'stand':if(play){m.tmr-=dt;if(m.tmr<0){m.st='ring';m.t=0}}break;
      case'emerge':{const a=m.yaw;wx=Math.sin(a)*m.sp*.75;wz=Math.cos(a)*m.sp*.75;if(m.t>1.1+m.seed*.5){m.st='ring';m.t=0;m.cool=R()*1.5}break}
      case'up':{const u=clamp(m.t/.5),e=u*u*(3-2*u);this.gait(m,0);this.stand(m,dt,{});const qy=m.p.y;_f.set(Math.sin(m.yaw),0,Math.cos(m.yaw));basis(_f,_n.copy(m.n),_q);m.q.slerpQuaternions(m.q0,_q,e);m.p.y=lerp(m.y0,qy,e)+Math.sin(Math.PI*u)*.16*m.s;this.flail(m,dt,26,1-u);const c=Math.cos(m.yaw),s=Math.sin(m.yaw),w=smooth(.45,1,u);for(let L=0;L<6;L++){const h=m.K.home[L],q=L*3,X=m.x+(h[0]*c+h[1]*s)*m.s,Z=m.z+(-h[0]*s+h[1]*c)*m.s;m.F[q]=lerp(m.F[q],X,w);m.F[q+1]=lerp(m.F[q+1],gh(X,Z),w);m.F[q+2]=lerp(m.F[q+2],Z,w)}if(u>=1){m.st='ring';m.t=0;m.sw.fill(-1);m.cool=.3+R()*1.5;m.ang=Math.atan2(m.x-mp.x,m.z-mp.z)}m.wg=damp(m.wg,0,6,dt);return}
      case'stagger':md=.5;m.vx+=m.v.x*dt*9;m.vz+=m.v.z*dt*9;m.v.multiplyScalar(Math.exp(-6*dt));pit=.22*Math.sin(Math.PI*clamp(m.t/.5));fc=Math.atan2(dx,dz);if(m.t>.5){m.st='ring';m.t=0;m.cool=.2+R()*.6;m.v.set(0,0,0)}break;
      case'flee':wx=-dx/d*m.sp*1.35;wz=-dz/d*m.sp*1.35;if(m.t>(m.ft||2)){m.st='ring';m.t=0;m.ang=Math.atan2(-dx,-dz);m.rad=8+R()*4}break;
      case'aim':{ // 배를 다리 사이로 말아 산을 쏜다
        fc=Math.atan2(dx,dz);const u=m.t/1.0;gb=-1.9*smooth(0,.5,u)*(1-smooth(.8,1,u));pit=.5*smooth(0,.5,u)*(1-smooth(.8,1,u));hh=1+.35*smooth(0,.5,u)*(1-smooth(.8,1,u));md=.4;m.glow=u>.2&&u<.66?smooth(.2,.6,u):0;if(u>.62&&!m.shot){m.shot=1;if(play)this.spit(m,mt)}if(u>=1){m.st='ring';m.t=0;m.cool=2+R()*2.4}break}
      case'bite':{const a=m.bt,u=m.t/a.d,f=mt.feet[a.leg].p,q=Math.hypot(f.x-m.x,f.z-m.z);ty=f.y+.25;fc=Math.atan2(f.x-m.x,f.z-m.z);if(sol){const wi=smooth(0,.35,u)*(1-smooth(.46,.54,u));md=.15+1.0*wi;pit=.22*wi-.10*smooth(.46,.55,u)*(1-smooth(.7,1,u));if(q>.5*m.s||u>.45&&u<.56){wx=Math.sin(fc)*(u>.45?3.5:1.4);wz=Math.cos(fc)*(u>.45?3.5:1.4)}}else{md=.35+.4*Math.sin(m.t*19);if(q>.42*m.s){wx=Math.sin(fc)*1.8;wz=Math.cos(fc)*1.8}}
        if(u>.52&&!a.hit){a.hit=1;if(q<1.0*m.s&&play&&!mt.flying){this.game.damage(sol?TUNE.sol:TUNE.bite);this.sfx?.(sol?'snap':'nip',m)}}if(u>=1){if(R()<(sol?.35:.6)&&q<.9*m.s)m.t=0,a.hit=0;else{m.st='ring';m.t=0;m.cool=.6+R()*2;m.ang=Math.atan2(-dx,-dz)+(R()-.5)}}break}
      default:{ // ring: 둘레를 돌다가 달려든다
        const keep=k=='acid'?8.5:k=='honey'?15:0;
        if(k=='acid'){if(m.cool<0&&d<13&&d>4.5&&this.cnt.aim<5+this.wave&&play&&!mt.dead){m.st='aim';m.t=0;m.shot=0;this.cnt.aim++;break}if(d<4.6){m.st='flee';m.t=0;m.ft=.8+R()*.6;break}}
        else if(k=='honey'){if(d<8){m.st='flee';m.t=0;m.ft=1+R();break}}
        else if(!m.go&&m.cool<0&&play&&!mt.dead&&this.cnt.atk<cap&&R()<dt*3){m.go=true;this.cnt.atk++;m.t=0}
        if(m.go){let b=0,bd=1e9;for(let L=0;L<4;L++){const f=mt.feet[L].p,q=Math.hypot(f.x-m.x,f.z-m.z)+(m.leg==L?-.5:0);if(q<bd){bd=q;b=L}}m.leg=b;const f=mt.feet[b].p,ex=f.x-m.x,ez=f.z-m.z,q=Math.hypot(ex,ez)||1;ty=f.y+.3;md=.35;const v=m.sp*(sol?1.05:1.12);wx=ex/q*v;wz=ez/q*v;
          if(q<.52*m.s+.12){m.go=false;if(!sol&&!mt.flying&&this.cnt.cl<13&&R()<.5){const T=SLOT[b>>1],used=this.men.filter(o=>o.cl&&o.cl.leg==b).map(o=>o.cl.n),fr=T.map((_,i)=>i).filter(i=>!used.includes(i));if(!fr.length){m.cool=.5;break}const n=fr[Math.floor(R()*fr.length)];this.cnt.cl++;m.st='cling';m.t=0;m.cl={leg:b,n,u:.35,to:T[n][0]+(R()-.5)*.2,phi:T[n][1]+(R()-.5)*.25,tm:9+R()*9};this.path(m,mt,0,_a);m.off.subVectors(m.p,_a);return}m.st='bite';m.t=0;m.bt={d:sol?.95:.5,leg:b,hit:0}}else if(m.t>7){m.go=false;m.cool=R()}}
        else{m.ang+=m.side*dt*(.14+.22*m.seed);if(R()<dt*.25)m.side*=-1;if(R()<dt*.3)m.rad=(keep||4.6)+R()*(keep?3.5:6);const gx=mp.x+Math.sin(m.ang)*m.rad,gz=mp.z+Math.cos(m.ang)*m.rad;let ex=gx-m.x,ez=gz-m.z;const r0=Math.hypot(gx,gz);if(r0>ARENA-3){ex=gx*(ARENA-3)/r0-m.x;ez=gz*(ARENA-3)/r0-m.z}const q=Math.hypot(ex,ez);
          // 개미처럼 가다 서다, 구불구불
          const T=this.time,b=Math.sin(T*.9+m.seed*50)+Math.sin(T*.53+m.seed*31);let v=q>5?m.sp:clamp(q*1.1,0,m.sp*.75);if(q<4&&b<-.5)v=0;const j=.55*Math.sin(T*2.1+m.seed*60)+.3*Math.sin(T*3.7+m.seed*17);if(q>.3){const c=Math.cos(j),s=Math.sin(j);wx=(ex*c+ez*s)/q*v;wz=(-ex*s+ez*c)/q*v}if(d<3.4&&k!='honey'){wx-=dx/d*2.8;wz-=dz/d*2.8}if(v<.1)fc=Math.atan2(dx,dz);if(mt.dead){hh=1+.05*Math.sin(T*9+m.seed*9);md=.4}}}}
    this.move(m,dt,wx,wz,fc);this.gait(m,dt);this.stand(m,dt,{pit,h:hh});this.face(m,dt,mp.x,ty,mp.z,md,gb);if(m.wg)m.wg=damp(m.wg,0,6,dt)}
  /* 서로 비키고, 몸이 향한 쪽으로 나아간다 */
  move(m,dt,wx,wz,fc){const g=this.grid,X=Math.floor(m.x/1.2),Z=Math.floor(m.z/1.2);let px=0,pz=0;if(m.st!='emerge')for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const c=g.get((X+i)*4096+Z+j);if(c)for(const o of c){if(o===m)continue;const x=m.x-o.x,z=m.z-o.z,q=x*x+z*z,r=.34*(m.s+o.s);if(q<r*r&&q>1e-6){const e=Math.sqrt(q),f=(r-e)/e*Math.min(1.6,o.K.m/m.K.m);px+=x*f;pz+=z*f}}}
    if(m.k!='queen'&&this.queen.st!='nest'&&!this.queen.ko){const x=m.x-this.queen.x,z=m.z-this.queen.z,e=Math.hypot(x,z)||1;if(e<1.9){px+=x/e*(1.9-e);pz+=z/e*(1.9-e)}}
    wx+=px*3.5;wz+=pz*3.5;m.x+=px*Math.min(1,dt*3.5);m.z+=pz*Math.min(1,dt*3.5);
    for(const n of NESTS){if(m.st=='emerge')break;const x=m.x-n.x,z=m.z-n.z,e=Math.hypot(x,z);if(e<1.5){wx+=x/e*4;wz+=z/e*4}}
    const r=Math.hypot(m.x,m.z);if(r>ARENA-1&&m.st!='emerge'){wx-=m.x/r*(r-ARENA+1)*4;wz-=m.z/r*(r-ARENA+1)*4}
    const v=Math.hypot(wx,wz),tr=m.k=='queen'?2.6:9,mw=m.k=='queen'?1.7:m.k=='soldier'?6:10,da=fc!==null&&fc!==undefined?wrapA(fc-m.yaw):v>.15?wrapA(Math.atan2(wx,wz)-m.yaw):0;m.wy=damp(m.wy,clamp(da*tr,-mw,mw),16,dt);m.yaw=wrapA(m.yaw+m.wy*dt);
    const k=Math.max(.12,smooth(-.2,.8,Math.cos(da))),s=Math.sin(m.yaw),c=Math.cos(m.yaw),f=fc===null||fc===undefined?.72:0,a=lerp(wx*k,s*v*k,f),b=lerp(wz*k,c*v*k,f);m.vx=damp(m.vx,a,10,dt);m.vz=damp(m.vz,b,10,dt);m.x+=m.vx*dt;m.z+=m.vz*dt}

  /* ───── 날개미: 머리 위를 돌다가 내리꽂는다 */
  flyer(m,dt,mt,play){const R=this.R,mp=mt.J.O,T=this.time,p=m.p;if(m.st=='ring'||m.st=='stand'||m.st=='stagger'){m.st='fly';m.t=0;m.cool=2+R()*3}let tx,ty,tz,sp=m.sp*1.35,k=2.6;const dx=mp.x-p.x,dz=mp.z-p.z,d=Math.hypot(dx,dz)||1;
    if(m.st=='fly'||m.st=='flee'){m.ang+=m.side*dt*(.5+.5*m.seed);const r=(m.st=='flee'?12:6.2)+2.5*Math.sin(T*.4+m.seed*9);tx=mp.x+Math.sin(m.ang)*r;tz=mp.z+Math.cos(m.ang)*r;ty=gh(p.x,p.z)+2.7+1.5*m.seed+.35*Math.sin(T*2.1+m.seed*30);if(m.st=='flee'&&m.t>(m.ft||2)){m.st='fly';m.t=0}if(m.st=='fly'&&m.cool<0&&play&&!mt.dead&&d<11&&R()<dt*1.6){m.st='dive';m.t=0;m.hit=0}}
    else{const a=mt.J.head;tx=a.x;ty=a.y-.1;tz=a.z;sp=9.5;k=4.5;if(m.hit){const q=m.t-m.ht;ty+=4;tx=p.x+m.v.x;tz=p.z+m.v.z;sp=6;if(q>.8){m.st='fly';m.t=0;m.cool=2.5+R()*4}}else if(p.distanceTo(_a.set(tx,ty,tz))<.95){m.hit=1;m.ht=m.t;m.v.set(-dx/d*6,0,-dz/d*6);if(play){this.game.damage(TUNE.wing);this.sfx?.('nip',m)}}else if(m.t>2.4){m.hit=1;m.ht=m.t;m.v.set(-dx/d*6,0,-dz/d*6)}}
    _a.set(tx-p.x,ty-p.y,tz-p.z);const L=_a.length()||1,v=Math.min(sp,L*2.2);m.vx=damp(m.vx,_a.x/L*v,k,dt);m.vz=damp(m.vz,_a.z/L*v,k,dt);m.alt=damp(m.alt,clamp(_a.y*2.4,-7,5),k,dt);p.x+=m.vx*dt;p.z+=m.vz*dt;p.y=Math.max(p.y+m.alt*dt,gh(p.x,p.z)+.5);m.x=p.x;m.z=p.z;
    const w=m.st=='dive'?Math.atan2(dx,dz):Math.hypot(m.vx,m.vz)>.8?Math.atan2(m.vx,m.vz):m.yaw,o=m.yaw;m.yaw=wrapA(m.yaw+clamp(wrapA(w-m.yaw)*6,-6,6)*dt);m.wy=wrapA(m.yaw-o)/Math.max(dt,1e-3);_q.setFromEuler(_e.set(-.45+(m.st=='dive'&&!m.hit?.55:0)+.06*Math.sin(T*7+m.seed*9),m.yaw,clamp(-m.wy*.18,-.6,.6),'YXZ'));_e.order='XYZ';m.q.slerp(_q,1-Math.exp(-9*dt));m.wg=damp(m.wg,1,5,dt);m.yy=undefined;
    this.flail(m,dt,60,.25);m.gb=damp(m.gb,-.22+.06*Math.sin(T*9+m.seed*9),6,dt);this.face(m,dt,mp.x,mp.y,mp.z,m.st=='dive'?.7:.2,-.22)}

  /* ───── 여왕 */
  reign(m,dt,mt,play){const R=this.R,mp=mt.J.O,dx=mp.x-m.x,dz=mp.z-m.z,d=Math.hypot(dx,dz)||1,to=Math.atan2(dx,dz),mad=m.hp<m.K.hp*.5?1.3:1;let wx=0,wz=0,fc=to,md=.12,gb=0,pit=0,hh=1;if(m.st=='flee'){m.st='stagger';m.t=0}if(mt.dead&&m.st!='emerge'){m.st='ring'}
    switch(m.st){
      case'emerge':{const u=smooth(-1,2.4,m.t);fc=Math.atan2(-NESTS[0].x,-NESTS[0].z);wx=Math.sin(fc)*2.4*u;wz=Math.cos(fc)*2.4*u;md=.5;if(m.t>3.2){m.st='call';m.t=0}break}
      case'stagger':{const u=m.t/.9;pit=.18*Math.sin(Math.PI*clamp(u));md=.7;m.vx+=m.v.x*dt*6;m.vz+=m.v.z*dt*6;if(u>1){m.st='ring';m.t=0;m.cool=.3}break}
      case'call':{const u=m.t/1.5,w=smooth(0,.25,u)*(1-smooth(.8,1,u));pit=.34*w;md=.3+.9*w+.1*Math.sin(m.t*40)*w;gb=.3*w;hh=1+.14*w;if(u>.3&&!m.shot){m.shot=1;this.sfx?.('call',m);for(const o of this.men)if(o!==m&&this.isUp(o)&&o.k!='honey'){o.cool=Math.min(o.cool,R()*1.2)}}if(u>=1){m.st='ring';m.t=0;m.cool=.8}break}
      case'spray':{const u=m.t/1.5,w=smooth(0,.35,u)*(1-smooth(.85,1,u));gb=-1.5*w;pit=.34*w;hh=1+.38*w;md=.5;m.glow=smooth(.15,.45,u)*(1-smooth(.8,.9,u));const n=Math.floor((u-.5)/.045);if(u>.5&&n>m.shot&&n<7){m.shot=n;if(play)this.spit(m,mt,13,1.35,1.9)}if(u>=1){m.st='ring';m.t=0;m.cool=1.6/mad}break}
      case'bite':{const u=m.t/1.15*mad,wi=smooth(0,.42,u)*(1-smooth(.50,.58,u)),ex=smooth(.50,.58,u)*(1-smooth(.68,1,u));md=.12+1.05*wi;pit=.16*wi-.06*ex;hh=1+.06*wi;if(u<.42&&d>3.4){wx=dx/d*2.5;wz=dz/d*2.5}if(u>.48&&u<.62){wx=Math.sin(m.yaw)*9;wz=Math.cos(m.yaw)*9;fc=m.yaw}else if(u>.42)fc=m.yaw;
        if(u>.56&&!m.shot){m.shot=1;_a.set(0,0,.33*m.s).applyQuaternion(m.q).add(m.p);let n=1e9;for(const c of mt.colliders())n=Math.min(n,Math.hypot(c.p.x-_a.x,c.p.z-_a.z)-c.r);if(n<.95&&play&&!mt.flying){this.game.damage(TUNE.queen);this.sfx?.('snap',m);this.game.shake(.5);mt.vel.x+=Math.sin(m.yaw)*6;mt.vel.z+=Math.cos(m.yaw)*6}else this.sfx?.('snap',m)}if(u>=1){m.st='ring';m.t=0;m.cool=(.7+R()*.8)/mad}break}
      default:if(d>3.8){wx=dx/d*m.sp*mad;wz=dz/d*m.sp*mad}else if(d<2.9){wx=-dx/d*1.2;wz=-dz/d*1.2}md=.18+.08*Math.sin(this.time*3);if(m.cool<0&&play&&!mt.dead&&Math.abs(wrapA(to-m.yaw))<.5){if(d<5.2&&R()<.8){m.st='bite'}else if(d>5&&d<17){m.st=R()<.62?'spray':d<8?'bite':'call'}else if(d<=5){m.st='bite'}if(m.st!='ring'){m.t=0;m.shot=0}}}
    m.v.multiplyScalar(Math.exp(-5*dt));this.move(m,dt,wx,wz,fc);this.gait(m,dt,.8);this.stand(m,dt,{pit,h:hh});this.face(m,dt,mp.x,mp.y+.4,mp.z,md,gb);
    // 사마귀와 몸이 겹치지 않게
    const r=2.5;if(d<r&&!mt.flying){const q=(r-d)*Math.min(1,dt*8);mt.pos.x+=dx/d*q*.5;mt.pos.z+=dz/d*q*.5;m.x-=dx/d*q*.5;m.z-=dz/d*q*.5}}

  /* ───── 그래픽 카드로 */
  upload(){const D=this.tex.image.data,T=this.time;for(const m of this.men){if(m.st=='nest')continue;if(m.ko&&m.sleep>1.5){if(m.baked)continue;m.baked=true}else m.baked=false;const o=m.i*TW*4,q=m.q,F=m.F,w=m.seed*50,ko=m.ko?1-m.curl:1;
      D[o]=m.p.x;D[o+1]=m.p.y;D[o+2]=m.p.z;D[o+3]=m.s;D[o+4]=q.x;D[o+5]=q.y;D[o+6]=q.z;D[o+7]=q.w;D[o+8]=m.hy;D[o+9]=m.hp2;D[o+10]=m.md;D[o+11]=m.gb;
      D[o+12]=(.55*Math.sin(T*4.3+w)+.35*Math.sin(T*7.9+w*1.7))*ko-(1-ko)*.8;D[o+13]=(.55*Math.sin(T*4.9+w*1.3+1)+.35*Math.sin(T*8.3+w*.7))*ko-(1-ko)*.8;D[o+14]=m.wg;D[o+15]=m.ko?.15:.75*Math.sin(T*97+w);
      for(let L=0;L<6;L++){const k=o+16+L*4;D[k]=F[L*3];D[k+1]=F[L*3+1];D[k+2]=F[L*3+2]}D[o+40]=m.flash;D[o+41]=m.gy;D[o+42]=m.st=='aim'||m.st=='spray'?m.glow||0:0}
    this.tex.needsUpdate=true}
  cull(F,c){const d=this.draw;for(const k in d)d[k].begin();for(const m of this.men){if(m.st=='nest')continue;const D=d[m.k];_S.center.copy(m.p);_S.radius=m.s*.75+2.2;if(!F.intersectsSphere(_S))continue;D.put(D.sh,m.i);_S.radius=m.s*.8;if(!F.intersectsSphere(_S))continue;const q=m.p.distanceToSquared(c);D.put(q<(m.k=='queen'?900:110)?D.hi:D.lo,m.i);if(D.wg)D.put(D.wg,m.i)}for(const k in d)d[k].end()}
}
/* 사마귀 몸에서 개미가 자리 잡는 곳: [다리→몸통 길의 위치, 옆으로 도는 각] */
const SLOT=[[[1.5,.5],[2.45,-.5],[4.75,.95],[5.6,.35]],[[1.5,.5],[2.45,-.5],[4.3,1.0],[5.35,.55],[6.35,.95]]];
const _M=new THREE.Matrix4(),_C=new THREE.Color(),_S=new THREE.Sphere();
