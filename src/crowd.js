// 100명: 관절 위치 기반 애니메이션 + 베를레 래그돌 + GPU 스키닝
import * as THREE from 'three';
import {clamp,lerp,smooth,damp,TAU,wrapA,rng,ik2,GLSL_NOISE} from './util.js';
import {height,ARENA} from './terrain.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const N=100,NB=16;
const HL=0,HR=1,SL=2,SR=3,HD=4,EL=5,ER=6,WL=7,WR=8,KL=9,KR=10,AL=11,AR=12,TL=13,TR=14,NP=15;
/* 기본 자세(팔을 벌린 A 자세) 관절 — tools/make_humans.py 와 같은 값 */
export const REST=[[.095,.92,0],[-.095,.92,0],[.185,1.43,-.01],[-.185,1.43,-.01],[0,1.66,.02],[.376,1.212,-.02],[-.376,1.212,-.02],[.533,1.006,.02],[-.533,1.006,.02],[.105,.50,.012],[-.105,.50,.012],[.115,.085,-.025],[-.115,.085,-.025],[.13,.03,.125],[-.13,.03,.125]];
const ANCH={pel:[0,.92,0],spi:[0,1.08,0],che:[0,1.25,0],hea:[0,1.50,-.005]};
const D0=(a,b)=>Math.hypot(REST[a][0]-REST[b][0],REST[a][1]-REST[b][1],REST[a][2]-REST[b][2]);
const LN={ua:D0(SL,EL),fa:D0(EL,WL),th:D0(HL,KL),sh:D0(KL,AL)};
const CON=[[HL,HR,1],[SL,SR,1],[HL,SL,.9],[HR,SR,.9],[HL,SR,.9],[HR,SL,.9],[HD,SL,.9],[HD,SR,.9],[HD,HL,.25],[HD,HR,.25],[SL,EL,1],[SR,ER,1],[EL,WL,1],[ER,WR,1],[HL,KL,1],[HR,KR,1],[KL,AL,1],[KR,AR,1],[AL,TL,1],[AR,TR,1],[KL,TL,.5],[KR,TR,.5]].map(c=>[...c,D0(c[0],c[1])]);
const MINS=[[AL,HL,.42],[AR,HR,.42],[WL,SL,.2],[WR,SR,.2],[KL,KR,.15],[KL,SL,.36],[KR,SR,.36],[AL,AR,.12],[EL,HL,.18],[ER,HR,.18],[WL,HD,.16],[WR,HD,.16]];
const RAD=[.12,.12,.13,.13,.115,.055,.055,.05,.05,.07,.07,.055,.055,.035,.035],MASS=[3,3,3,3,1.6,1,1,.7,.7,1.6,1.6,1,1,.5,.5];
/* 회전 기준틀 */
const basis=(dir,side)=>{const z=dir.clone().normalize(),x=side.clone().addScaledVector(z,-side.dot(z)).normalize(),y=z.clone().cross(x);return new THREE.Matrix3().set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z)};
const rv=i=>V(...REST[i]),LIMB=[[4,SL,EL],[5,EL,WL],[6,WL,null],[7,SR,ER],[8,ER,WR],[9,WR,null],[10,HL,KL],[11,KL,AL],[12,AL,TL],[13,HR,KR],[14,KR,AR],[15,AR,TR]];
const RINV=[];for(const[b,a,c]of LIMB){const d=c===null?rv(a).sub(rv(a==WL?EL:ER)):rv(c).sub(rv(a));RINV[b]=basis(d,V(1,0,0)).transpose()}

export class Crowd{
  constructor(){
    this.men=[];this.R=rng(20270101);this.alive=N;this.events=[];this.grid=new Map();this.time=0;
    this.tex=new THREE.DataTexture(new Float32Array(NB*3*N*4),NB*3,N,THREE.RGBAFormat,THREE.FloatType);this.tex.needsUpdate=true;
    for(let i=0;i<N;i++){const R=this.R;this.men.push({i,P:new Float32Array(NP*3),Q:new Float32Array(NP*3),F:new Float32Array(NP*3),s:.94+R()*.11,x:0,z:0,yaw:0,vx:0,vz:0,ph:R(),st:'run',t:0,hp:100,bold:R(),style:R(),hand:R()<.5?1:-1,tmr:R()*3,ang:0,rad:6,bl:0,ko:false,sleep:0,pin:null,look:0,lean:0,ry:0,sp:3.6+R()*1.9,cool:R()*2,side:R()<.5?1:-1,hx:0,hz:1})}
    this.reset()}
  reset(){const R=this.R;this.alive=N;this.men.forEach((m,i)=>{const a=TAU*(i/N)+R()*.5,g=Math.floor(i/14)*TAU/7+R()*.75,r=17+R()*9;const q=i%3?g:a;m.x=Math.sin(q)*r;m.z=Math.cos(q)*r;m.yaw=q+Math.PI;m.vx=m.vz=0;m.st='stand';m.t=0;m.hp=125;m.ko=false;m.sleep=0;m.pin=null;m.bl=0;m.tmr=1+R()*2.2;m.ang=R()*TAU;m.rad=5.2+R()*4.5;m.lean=0;m.atk=null;this.animate(m,.016,null);m.Q.set(m.P)})}
  w(m,i,o){const k=i*3;return o.set(m.P[k],m.P[k+1],m.P[k+2])}
  center(m,o){const P=m.P;return o.set((P[0]+P[3]+P[6]+P[9])/4,(P[1]+P[4]+P[7]+P[10])/4,(P[2]+P[5]+P[8]+P[11])/4)}
  isUp(m){return !m.ko&&(m.st=='run'||m.st=='ring'||m.st=='attack'||m.st=='stand'||m.st=='flee'||m.st=='up'||m.st=='cheer'||m.st=='stagger')}

  /* ───── 선 자세·달리기·주먹질: 관절 위치를 만든다 */
  animate(m,dt,man){
    const P=m.P,s=m.s,sp=Math.hypot(m.vx,m.vz),c=Math.cos(m.yaw),n=Math.sin(m.yaw);
    const lx=m.vx*c-m.vz*n,lz=m.vx*n+m.vz*c; // 몸 기준 속도
    const r=smooth(1.6,4.2,sp),w=smooth(.1,.7,sp),T=lerp(1.08,.60,smooth(.8,6.2,sp)),duty=lerp(.62,.38,r);if(sp>.08)m.ph=(m.ph+dt/T)%1;
    const ux=sp>.08?lx/sp:0,uz=sp>.08?lz/sp:1,L=sp*T*duty,t=m.t,fight=(m.st=='ring'||m.st=='attack'||m.st=='stagger')?1:0;m.fg=damp(m.fg||0,fight*(1-r*.7),6,dt);const fg=m.fg;
    const ph=m.ph*TAU,T2=this.time*(1.2+m.style*.6)+m.i;
    let py=(.915-.035*r-.055*fg)+w*(.012+.03*r)*Math.cos(ph*2+.6)+.006*Math.sin(T2*1.6),pit=.05+.24*r*Math.sign(lz||1)*Math.abs(uz)+.10*fg+m.lean,rol=-lx*.03+.03*w*Math.sin(ph)+.015*Math.sin(T2),
      hipY=w*.17*Math.sin(ph)+fg*.35*m.hand,shY=-w*(.14+.20*r)*Math.sin(ph)+fg*.22*m.hand+.04*Math.sin(T2*.7),pz=0,px=.018*Math.sin(T2*.8)*(1-w);
    // 팔: [앞뒤각, 벌림, 팔꿈치]
    const sw=Math.sin(ph)*lerp(.34,.92,r)*w,gd=m.style;let aL=[-sw+lerp(.06,.05,r),.13+.1*r,lerp(.28,1.55,r)],aR=[sw+lerp(.06,.05,r),.13+.1*r,lerp(.28,1.55,r)];
    const gk=gd<.45?[h=>h==m.hand?.25:.72,.24,2.15]:gd<.75?[h=>.55+.1*h,.52,1.05]:[h=>h==m.hand?-.1:1.0,.38,1.35],G=(a,h)=>{a[0]=lerp(a[0],gk[0](h)+.10*Math.sin(T2*3.1+h),fg);a[1]=lerp(a[1],gk[1],fg);a[2]=lerp(a[2],gk[2]+.12*Math.sin(T2*2.3+h),fg)};G(aL,1);G(aR,-1);
    let kick=0,kh=0,hx=0,hy=0;
    if(m.st=='attack'&&m.atk){const u=t/m.atk.d,A=m.hand<0?aR:aL,B=m.hand<0?aL:aR;
      if(m.atk.k=='punch'){const wi=smooth(0,.30,u)*(1-smooth(.34,.48,u)),ex=smooth(.34,.48,u)*(1-smooth(.60,.95,u));A[0]+=-1.1*wi+1.05*ex;A[2]+=.5*wi-1.55*ex;A[1]+=.25*wi-.1*ex;shY+=-m.hand*(-.55*wi+.75*ex);hipY+=-m.hand*(-.2*wi+.3*ex);pit+=-.06*wi+.20*ex;pz+=-.05*wi+.16*ex;py-=.05*ex}
      else if(m.atk.k=='club'){const wi=smooth(0,.36,u)*(1-smooth(.40,.52,u)),ex=smooth(.40,.52,u)*(1-smooth(.66,1,u));for(const a of[A,B]){a[0]+=1.9*wi+.1*ex;a[2]+=-.2*wi-1.3*ex;a[1]-=.12*(wi+ex)}pit+=-.22*wi+.5*ex;py-=.10*ex;pz+=.14*ex}
      else if(m.atk.k=='kick'){const wi=smooth(0,.28,u)*(1-smooth(.3,.46,u));kick=smooth(.28,.46,u)*(1-smooth(.58,.95,u));kh=wi;pit+=.08*wi-.26*kick;aL[1]+=.4*(wi+kick);aR[1]+=.4*(wi+kick)}
      else{const ex=smooth(.1,.3,u)*(1-smooth(.8,1,u)),tg=Math.sin(u*26)*.10*ex;aL[0]=lerp(aL[0],1.35+tg,ex);aR[0]=lerp(aR[0],1.25-tg,ex);aL[2]=lerp(aL[2],.35,ex);aR[2]=lerp(aR[2],.35,ex);pit+=.18*ex-tg;py-=.13*ex;pz+=.05*ex}} // 붙잡고 당기기
    if(m.st=='flee'){const f=smooth(0,.3,t);aL[0]+=f*1.5+.35*Math.sin(ph*2);aR[0]+=f*1.3-.35*Math.sin(ph*2);aL[1]+=.35*f;aR[1]+=.35*f}
    if(m.st=='stagger'){const f=Math.sin(Math.PI*clamp(t/.55));pit-=.38*f;aL[1]+=.9*f;aR[1]+=.8*f;aL[0]+=.5*f;aR[0]+=.4*f;py-=.07*f}
    if(m.st=='cheer'){const j=Math.abs(Math.sin(T2*3.4+m.i));py+=.16*j;aL[0]=2.75+.25*Math.sin(T2*7);aR[0]=2.7-.25*Math.sin(T2*7);aL[1]=aR[1]=.3;aL[2]=aR[2]=.45;hy=.1*j}
    let up=1;if(m.st=='up'){up=smooth(.12,1,t/1.15);const cr=Math.sin(Math.PI*clamp(t/1.15));py=lerp(.34,py,up);pit+=(1-up)*1.05;aL[0]=lerp(.75,aL[0],up);aR[0]=lerp(.75,aR[0],up);aL[2]=lerp(.15,aL[2],up);aR[2]=lerp(.3,aR[2],up);pz-=.12*(1-up)}
    // 몸통
    const set=(i,x,y,z)=>{x*=s;y*=s;z*=s;const k=i*3;P[k]=m.x+x*c+z*n;P[k+1]=m.ry+y;P[k+2]=m.z-x*n+z*c};
    const ch=Math.cos(hipY),shh=Math.sin(hipY),cs=Math.cos(shY),ss=Math.sin(shY),sp1=Math.sin(pit),cp1=Math.cos(pit),ry=height(m.x,m.z);m.ry=m.ry===undefined||Math.abs(m.ry-ry)>.8?ry:damp(m.ry,ry,14,dt);
    const hipx=px,hipz=pz,H=[hipx,py,hipz],U=[Math.sin(rol)*-1,cp1,sp1];const SC=[H[0]+U[0]*.51,H[1]+U[1]*.51,H[2]+U[2]*.51-.01];
    const hl=[H[0]+ch*.095,H[1],H[2]-shh*.095],hr=[H[0]-ch*.095,H[1],H[2]+shh*.095],sl=[SC[0]+cs*.185,SC[1]-.03*Math.sin(rol*3),SC[2]-ss*.185],sr=[SC[0]-cs*.185,SC[1]+.03*Math.sin(rol*3),SC[2]+ss*.185];
    set(HL,...hl);set(HR,...hr);set(SL,...sl);set(SR,...sr);set(HD,SC[0]+U[0]*.2,SC[1]+.23*Math.cos(pit*.5),SC[2]+.23*Math.sin(pit*.5)+.02);
    const arm=(q,a,sg,e,wr)=>{const[a0,ab,el]=a,tw=shY*.7,ca=Math.cos(ab),f=(an,o)=>{const x=sg*Math.sin(ab)*o,y=-Math.cos(an)*ca,z=Math.sin(an)*ca;const X=x*Math.cos(tw)+z*Math.sin(tw),Z=-x*Math.sin(tw)+z*Math.cos(tw);return[X,y*Math.cos(pit)+Z*-Math.sin(pit)*.6,Z*Math.cos(pit)+y*Math.sin(pit)*-.5]};
      const u=f(a0,1),v=f(a0+el,-.35*smooth(.2,1.2,el)+.6*(1-smooth(.2,1.2,el)));const l1=LN.ua/Math.hypot(...u),l2=LN.fa/Math.hypot(...v);const E=[q[0]+u[0]*l1,q[1]+u[1]*l1,q[2]+u[2]*l1];set(e,...E);set(wr,E[0]+v[0]*l2,E[1]+v[1]*l2,E[2]+v[2]*l2)};
    arm(sl,aL,1,EL,WL);arm(sr,aR,-1,ER,WR);
    // 다리: 디딘 발은 땅에 고정
    for(let k=0;k<2;k++){const sg=k?-1:1,q=(m.ph+k*.5)%1;let a,y=0,fp=0;if(q<duty){const u=q/duty;a=(.5-u)*L;fp=-.25*r*smooth(.15,0,u)*(1-r*.5)+smooth(.62,1,u)*.75;y=smooth(.62,1,u)*.085}else{const u=(q-duty)/(1-duty),e=u*u*(3-2*u);a=(e-.5)*L;y=lerp(.10,.40,r)*Math.sin(Math.PI*Math.pow(u,.72))*w+.085*(1-u)*w;fp=lerp(.95,-.2,smooth(0,.85,u))*(.5+.5*r)}
      a*=w;y*=w;fp*=w;let fx=sg*lerp(.115,.055,r)+ux*a+sg*.07*fg,fz=uz*a+(-sg*m.hand)*-.16*fg*(1-w)+.01;
      if(m.st=='up'){const e=1-up;fx+=sg*.10*e;fz+=(k?.10:-.28)*e;y+=(k?0:.02)*e;fp+=(k?0:.6)*e}
      if(kick+kh>0&&sg==m.hand){fz=lerp(fz,lerp(-.1,.78,kick),Math.max(kick,kh));y=lerp(y,lerp(.35,.85,kick),Math.max(kick,kh));fp=lerp(fp,-.7,kick)}
      let gx=m.x+(fx*c+fz*n)*s,gz=m.z+(-fx*n+fz*c)*s;
      /* 디딘 발은 세상에 잠그고, 몸이 멀어지면 들어서 옮긴다. 흔드는 발은 잠긴 곳에서 부드럽게 떠난다 */
      {const F=(m.lock??=[{},{}])[k],O=m.lock[1-k],free=m.st=='up'||(kick+kh>.02&&sg==m.hand);if(!(this.time-F.at<.1)||m.bl>.4||F.at===undefined){F.x=gx;F.z=gz;F.ox=F.oz=0;F.s=-1}F.at=this.time;
        const swing=free||(w>.25&&q>=duty);
        if(swing){if(F.m!=1){F.ox=F.x-gx;F.oz=F.z-gz;F.m=1;F.e=1;F.s=-1}F.e=free?Math.max(0,F.e-dt*6):1-smooth(0,.8,(q-duty)/(1-duty));F.x=gx+F.ox*F.e;F.z=gz+F.oz*F.e}
        else{F.m=0;const dx=gx-F.x,dz=gz-F.z,dd=Math.hypot(dx,dz);
          if(F.s<0&&dd>(w>.25?.30:.16)*s&&!(O.s>=0&&O.s<.75)){F.s=0;F.bx=F.x;F.bz=F.z}
          if(F.s>=0){F.s=Math.min(1,F.s+dt/.21);const e=F.s*F.s*(3-2*F.s);F.x=lerp(F.bx,gx,e);F.z=lerp(F.bz,gz,e);y=Math.max(y,.10*Math.sin(Math.PI*F.s));fp=Math.max(fp,.45*Math.sin(Math.PI*F.s)*(1-F.s));if(F.s>=1)F.s=-1}}
        gx=F.x;gz=F.z;const X=(gx-m.x)/s,Z=(gz-m.z)/s;fx=X*c-Z*n;fz=X*n+Z*c}
      const gy=height(gx,gz)-m.ry;
      const hp=k?hr:hl;_r.set(hp[0],hp[1],hp[2]);_t.set(fx,y+.085+gy/s,fz-.02);if(m.st=='cheer')_t.y+=hy+.1*Math.abs(Math.sin(T2*3.4+m.i));_p.set(sg*(.10+.25*fg),.0,1);ik2(_r,_t,LN.th,LN.sh,_p,_k);set(k?KR:KL,_k.x,_k.y,_k.z);set(k?AR:AL,_t.x,_t.y,_t.z);
      const fa=-.36-fp;set(k?TR:TL,_t.x+sg*.015+Math.sin(fa*0)*0,_t.y+Math.sin(fa)*.155,_t.z+Math.cos(fa)*.155)}
    if(m.bl>0){const e=m.bl*m.bl*(3-2*m.bl);for(let k=0;k<NP*3;k++)P[k]=lerp(P[k],m.F[k],e);m.bl=Math.max(0,m.bl-dt/(m.bd||.35));this.relax(m,3)}
  }
  relax(m,it){const P=m.P,s=m.s;for(let n=0;n<it;n++)for(const[a,b,w,l]of CON){const i=a*3,j=b*3,x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2],d=Math.sqrt(x*x+y*y+z*z)||1e-5,q=(d-l*s)/d*.5*w;P[i]+=x*q;P[i+1]+=y*q;P[i+2]+=z*q;P[j]-=x*q;P[j+1]-=y*q;P[j+2]-=z*q}}

  /* ───── 래그돌 */
  toRag(m,st='rag'){if(m.st=='rag'||m.st=='cling'||m.st=='held'){m.st=st;m.t=0;m.sleep=0;return}
    const h=1/60;for(let k=0;k<NP;k++){m.Q[k*3]=m.P[k*3]-m.vx*h;m.Q[k*3+1]=m.P[k*3+1];m.Q[k*3+2]=m.P[k*3+2]-m.vz*h}m.st=st;m.t=0;m.sleep=0;m.atk=null}
  /* 타격: 방향·세기(m/s)·피해. 위쪽 몸이 더 밀려 자연스럽게 돈다 */
  hit(m,dx,dy,dz,pow,dmg,spin=.5,src='mantis'){
    if(m.st!='held'||src=='throw'){this.toRag(m);m.pin=null}
    const h=1/60,R=this.R,tw=(R()-.5)*spin*pow;for(let k=0;k<NP;k++){const top=k==HD||k==SL||k==SR||k>=EL&&k<=WR,f=pow*(top?1.12:.86)*(.93+R()*.14),q=k*3;const sd=(k%2?-1:1)*tw*.35;m.Q[q]-=(dx*f+dz*sd)*h;m.Q[q+1]-=dy*f*h;m.Q[q+2]-=(dz*f-dx*sd)*h}
    m.air=.0;this.hurt(m,dmg)}
  hurt(m,d){if(m.ko)return;m.hp-=d;if(m.hp<=0){m.ko=true;this.alive--;this.events.push({n:'ko',m})}}
  sim(m,dt,cols){
    const P=m.P,Q=m.Q,h=dt,g=-9.81*1.25*h*h,s=m.s;let mv=0,gr=0;
    for(let k=0;k<NP;k++){const i=k*3;let vx=(P[i]-Q[i])*.9965,vy=(P[i+1]-Q[i+1])*.9965,vz=(P[i+2]-Q[i+2])*.9965;const v2=vx*vx+vy*vy+vz*vz,mx=.5;if(v2>mx*mx){const q=mx/Math.sqrt(v2);vx*=q;vy*=q;vz*=q}Q[i]=P[i];Q[i+1]=P[i+1];Q[i+2]=P[i+2];P[i]+=vx;P[i+1]+=vy+g;P[i+2]+=vz}
    const pin=m.pin;
    for(let it=0;it<6;it++){
      for(const[a,b,w,l]of CON){const i=a*3,j=b*3,x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2],d=Math.sqrt(x*x+y*y+z*z)||1e-5,ma=MASS[a],mb=MASS[b],q=(d-l*s)/d*w/(ma+mb),qa=q*mb,qb=q*ma;P[i]+=x*qa;P[i+1]+=y*qa;P[i+2]+=z*qa;P[j]-=x*qb;P[j+1]-=y*qb;P[j+2]-=z*qb}
      for(const[a,b,l]of MINS){const i=a*3,j=b*3,x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2],d2=x*x+y*y+z*z,L=l*s;if(d2<L*L){const d=Math.sqrt(d2)||1e-5,q=(d-L)/d*.5;P[i]+=x*q;P[i+1]+=y*q;P[i+2]+=z*q;P[j]-=x*q;P[j+1]-=y*q;P[j+2]-=z*q}}
      if(it%2==0){ // 무릎은 앞으로 꺾이지 않는다
        const X=P[0]-P[3],Y=P[1]-P[4],Z=P[2]-P[5],ux=(P[6]+P[9]-P[0]-P[3]),uy=(P[7]+P[10]-P[1]-P[4]),uz=(P[8]+P[11]-P[2]-P[5]);let fx=Y*uz-Z*uy,fy=Z*ux-X*uz,fz=X*uy-Y*ux;const fl=Math.hypot(fx,fy,fz)||1;fx/=fl;fy/=fl;fz/=fl;
        for(let k=0;k<2;k++){const a=k*3,b=(KL+k)*3,c=(AL+k)*3,dx=P[b]-(P[a]+P[c])*.5,dy=P[b+1]-(P[a+1]+P[c+1])*.5,dz=P[b+2]-(P[a+2]+P[c+2])*.5,q=dx*fx+dy*fy+dz*fz;if(q<.02){const e=(.02-q)*.35;P[b]+=fx*e;P[b+1]+=fy*e;P[b+2]+=fz*e;P[c]-=fx*e*.5;P[c+1]-=fy*e*.5;P[c+2]-=fz*e*.5}
          const a2=(SL+k)*3,b2=(EL+k)*3,c2=(WL+k)*3,q2=(P[b2]-(P[a2]+P[c2])*.5)*fx+(P[b2+1]-(P[a2+1]+P[c2+1])*.5)*fy+(P[b2+2]-(P[a2+2]+P[c2+2])*.5)*fz;if(q2>-.01){const e=(q2+.01)*.3;P[b2]-=fx*e;P[b2+1]-=fy*e;P[b2+2]-=fz*e;P[c2]+=fx*e*.5;P[c2+1]+=fy*e*.5;P[c2+2]+=fz*e*.5}}}
      if(pin)for(const[k,p,w]of pin()){const i=k*3;P[i]+=(p.x-P[i])*w;P[i+1]+=(p.y-P[i+1])*w;P[i+2]+=(p.z-P[i+2])*w}
      if(it==2||it==5){for(let k=0;k<NP;k++){const i=k*3,y=height(P[i],P[i+2])+RAD[k]*s;if(P[i+1]<y){const pen=y-P[i+1];if(it==2&&Q[i+1]-P[i+1]>.075&&k<5)m.thud=Math.max(m.thud||0,(Q[i+1]-P[i+1])/h);P[i+1]=y;const fr=.28+Math.min(.5,pen*6);Q[i]=lerp(Q[i],P[i],fr);Q[i+2]=lerp(Q[i+2],P[i+2],fr);if(Q[i+1]<y)Q[i+1]=lerp(Q[i+1],P[i+1],.75);gr++}}
        const r=Math.hypot(P[0],P[2]),mr=ARENA+4;if(r>mr){for(let k=0;k<NP;k++){const i=k*3,q=(mr-r)/r*.3;P[i]+=P[0]*q;P[i+2]+=P[2]*q}}}
      if(cols&&it==4)for(let k=0;k<NP;k++){const i=k*3;for(const c of cols){const x=P[i]-c.p.x,y=P[i+1]-c.p.y,z=P[i+2]-c.p.z,R=c.r+RAD[k]*.8,d2=x*x+y*y+z*z;if(d2<R*R){const d=Math.sqrt(d2)||1e-4,q=Math.min(.10,(R-d))/d*.8;P[i]+=x*q;P[i+1]+=y*q;P[i+2]+=z*q}}}}
    for(let k=0;k<13;k+=2){const i=k*3;mv+=Math.abs(P[i]-Q[i])+Math.abs(P[i+1]-Q[i+1])+Math.abs(P[i+2]-Q[i+2])}m.mv=mv/7/h;m.gr=gr;m.vsp=Math.hypot(P[0]-Q[0],P[1]-Q[1],P[2]-Q[2])/h;
    m.x=(P[0]+P[3]+P[6]+P[9])/4;m.z=(P[2]+P[5]+P[8]+P[11])/4}
  /* 쓰러진 몸끼리 겹치지 않고 쌓이게 */
  pile(act){const S=[[HL,HR],[SL,SR],[HD,HD],[KL,KL],[KR,KR],[HL,SR]],g=this.grid;g.clear();const all=this.men.filter(m=>m.st=='rag'&&!(m.hidden));
    for(const m of all)for(let k=0;k<6;k++){const a=S[k][0]*3,b=S[k][1]*3,x=(m.P[a]+m.P[b])/2,z=(m.P[a+2]+m.P[b+2])/2,key=Math.floor(x/.5)*4096+Math.floor(z/.5);let c=g.get(key);if(!c)g.set(key,c=[]);c.push(m,k)}
    for(const m of act)for(let k=0;k<6;k++){const a=S[k][0]*3,b=S[k][1]*3,x=(m.P[a]+m.P[b])/2,y=(m.P[a+1]+m.P[b+1])/2,z=(m.P[a+2]+m.P[b+2])/2,X=Math.floor(x/.5),Z=Math.floor(z/.5);
      for(let ix=-1;ix<2;ix++)for(let iz=-1;iz<2;iz++){const c=g.get((X+ix)*4096+Z+iz);if(c)for(let q=0;q<c.length;q+=2){const o=c[q];if(o===m)continue;const u=S[c[q+1]],e=u[0]*3,f=u[1]*3,dx=x-(o.P[e]+o.P[f])/2,dy=y-(o.P[e+1]+o.P[f+1])/2,dz=z-(o.P[e+2]+o.P[f+2])/2,d2=dx*dx+dy*dy+dz*dz,R=(k<2?.15:.11)+(c[q+1]<2?.15:.11);
        if(d2<R*R&&d2>1e-7){const d=Math.sqrt(d2),p=(R-d)/d*.32,px=dx*p,py=(Math.abs(dy)+.05)*p*(dy<-.05?-1:1),pz=dz*p;for(const j of a==b?[a]:[a,b]){m.P[j]+=px;m.P[j+1]+=py;m.P[j+2]+=pz;m.Q[j]+=px*.75;m.Q[j+1]+=py*.85;m.Q[j+2]+=pz*.75}}}}}}

  /* ───── 판단 */
  update(dt,mt,playing){
    this.time+=dt;const R=this.R,mp=mt.J.O,S=mt.S,cols=mt.colliders(),act=[];let atk=0,cl=0;for(const m of this.men){if(m.st=='attack'||(m.st=='run'&&m.go))atk++;if(m.st=='cling')cl++}
    const cap=Math.min(28,13+(N-this.alive)*.16),g=this.sg??=new Map();g.clear();for(const m of this.men)if(this.isUp(m)){const k=Math.floor(m.x)*4096+Math.floor(m.z);let c=g.get(k);if(!c)g.set(k,c=[]);c.push(m)}
    const fx=Math.sin(mt.yaw),fz=Math.cos(mt.yaw);
    for(const m of this.men){m.t+=dt;
      if(m.st=='rag'||m.st=='cling'||m.st=='held'){
        if(m.st=='cling'){m.tmr-=dt;if(playing)this.events.push({n:'gnaw',m,d:dt*.42});if(m.tmr<0||mt.dead){m.st='rag';m.pin=null;m.t=0}}
        if(m.st=='rag'&&m.sleep>.6&&m.ko){ // 잠든 몸은 사마귀가 밟을 때만 깬다
          const d=Math.hypot(m.x-mp.x,m.z-mp.z);if(d>3.4*S)continue;let near=false;for(let i=9;i<17&&!near;i++){const c=cols[i];near=Math.hypot(c.p.x-m.x,c.p.z-m.z)<.9&&c.p.y<m.P[1]+.6}if(!near)continue;m.sleep=.35}
        act.push(m);continue}
      const dx=mp.x-m.x,dz=mp.z-m.z,ax=dx,az=dz;
      // 사마귀 몸 축에서 가장 가까운 점
      const al=clamp(-(dx*fx+dz*fz)/S,-1.5,.7)*S,tx=mp.x+fx*al,tz=mp.z+fz*al,ex=tx-m.x,ez=tz-m.z,d=Math.hypot(ex,ez)||1e-3,toA=Math.atan2(ex,ez);let wx=0,wz=0,face=toA,acc=7;
      m.cool-=dt;
      switch(m.st){
        case'stand':if(playing){m.tmr-=dt;if(m.tmr<0){m.st='run';m.go=false;m.t=0}}break;
        case'run':case'ring':{
          if(!playing&&mt.dead){m.st='cheer';m.t=0;break}
          if(!m.go&&m.cool<0&&atk<cap&&R()<dt*(1.5+m.bold*2)*(d<12?1:.25)){m.go=true;atk++}
          if(m.go){const reach=.62*S;if(d>reach+.28){const v=m.sp*(d>3?1:.8);wx=ex/d*v;wz=ez/d*v;m.st='run';if(m.t>9){m.go=false;m.t=0}}
            else{m.st='attack';m.t=0;m.go=false;const q=R();const back=(dx*fx+dz*fz)>.3;m.atk=(cl<9&&q<.20+(back?.12:0))?{k:'grab',d:.55,cling:true}:q<.55?{k:'punch',d:.52}:q<.74?{k:'kick',d:.62}:q<.88?{k:'club',d:.72}:{k:'grab',d:1.3};if(R()<.4)m.hand*=-1;m.atk.hit=false}}
          else{ // 에워싸고 기회를 본다
            m.ang+=m.side*dt*(.10+.14*m.style);if(R()<dt*.12)m.side*=-1;if(R()<dt*.25)m.rad=4.3+R()*4.6*(.5+this.alive/N*.5);const a=m.ang,gx=mp.x+Math.sin(a)*m.rad,gz=mp.z+Math.cos(a)*m.rad,qx=gx-m.x,qz=gz-m.z,qd=Math.hypot(qx,qz);const v=clamp(qd*.9,0,qd>5?m.sp:2.5);if(qd>.35){wx=qx/qd*v;wz=qz/qd*v}if(d<3.1&&!m.go){wx-=ex/d*2.6;wz-=ez/d*2.6}m.st=qd>5?'run':'ring';if(qd>5)face=Math.atan2(wx,wz);acc=5}
          break}
        case'attack':{const a=m.atk,u=m.t/a.d;if(d>.62*S&&a.k!='kick'){wx=ex/d*1.2;wz=ez/d*1.2}
          if(!a.hit&&u>.45){a.hit=true;if(a.cling&&!mt.flying){this.cling(m,mt);break}if(d<1.5*S&&playing)this.events.push({n:'punch',m,k:a.k})}
          if(u>=1){if(R()<.55&&d<1.2*S){m.t=0;const q=R();m.atk={k:q<.5?'punch':q<.75?'kick':'club',d:.5+R()*.25,hit:false}}else{m.st='ring';m.t=0;m.cool=1+R()*3;m.ang=Math.atan2(m.x-mp.x,m.z-mp.z);m.rad=4+R()*3}}break}
        case'stagger':if(m.t>.6){m.st='ring';m.t=0}acc=3;break;
        case'flee':{const v=m.sp*1.15;wx=-ex/d*v;wz=-ez/d*v;face=Math.atan2(wx,wz);if(m.t>m.ft){m.st='ring';m.t=0;m.cool=1+R()*2;m.ang=Math.atan2(m.x-mp.x,m.z-mp.z);m.rad=7+R()*3}break}
        case'up':if(m.t>1.15){m.st='ring';m.t=0;m.cool=.6+R()*2.4;m.ang=Math.atan2(m.x-mp.x,m.z-mp.z);m.rad=4.5+R()*3}acc=20;break;
        case'cheer':if(!mt.dead){m.st='ring'}break}
      if(m.st=='cling')continue;
      // 서로 밀치며 자리 잡기
      const X=Math.floor(m.x),Z=Math.floor(m.z);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const c=g.get((X+i)*4096+Z+j);if(c)for(const o of c){if(o===m)continue;const qx=m.x-o.x,qz=m.z-o.z,q=qx*qx+qz*qz;if(q<.62*.62&&q>1e-6){const e=Math.sqrt(q),f=(.62-e)/e*5;wx+=qx*f;wz+=qz*f;const p=Math.max(0,.42-e)/e*.25;m.x+=qx*p;m.z+=qz*p}}}
      const rr=Math.hypot(m.x,m.z);if(rr>ARENA-1){wx-=m.x/rr*(rr-ARENA+1)*3;wz-=m.z/rr*(rr-ARENA+1)*3}
      if(d<.46*S&&!mt.flying){const p=(.46*S-d)*.35;m.x-=ex/d*p;m.z-=ez/d*p}
      m.vx=damp(m.vx,wx,acc,dt);m.vz=damp(m.vz,wz,acc,dt);m.x+=m.vx*dt;m.z+=m.vz*dt;m.lean=damp(m.lean,clamp(((wx-m.vx)*Math.sin(m.yaw)+(wz-m.vz)*Math.cos(m.yaw))*.035,-.2,.25),6,dt);
      const da=wrapA(face-m.yaw),tr=m.st=='up'?2:8;m.yaw+=clamp(da*tr,-9,9)*dt;this.animate(m,dt,mt);m.look=mp}
    // 물리는 60Hz 고정
    this.acc=Math.min(.05,(this.acc||0)+dt);while(this.acc>=1/60){this.acc-=1/60;for(const m of act)this.sim(m,1/60,cols);this.pile(act)}
    for(const m of act){
      if(m.thud){if(m.thud>4)this.events.push({n:'thud',m,v:m.thud});if(m.thud>9&&m.st=='rag'&&!m.ko)this.hurt(m,(m.thud-9)*4);m.thud=0}
      if(m.st!='rag')continue;
      if(m.vsp>5.5&&m.t<2.5&&m.t>.03)for(const o of this.men)if(o!==m&&this.isUp(o)){const x=o.x-m.x,z=o.z-m.z;if(x*x+z*z<.55&&Math.abs(m.P[1]-o.P[1])<1){const v=m.vsp,i=1/(Math.hypot(m.P[0]-m.Q[0],m.P[2]-m.Q[2])||1);this.hit(o,(m.P[0]-m.Q[0])*i,.28,(m.P[2]-m.Q[2])*i,Math.min(8,v*.62),m.thrown?42:12,.6,'body');this.events.push({n:'bump',m:o,v})}}
      if(m.mv<.28&&m.gr>1)m.sleep+=dt;else m.sleep=Math.max(0,m.sleep-dt*2);
      if(!m.ko&&!mt.dead&&m.sleep>.25+m.style*.9||(!m.ko&&m.t>6))this.getUp(m);else if(!m.ko&&mt.dead&&m.sleep>.5)this.getUp(m)}
  }
  getUp(m){const P=m.P;m.F.set(P);m.bl=1;m.bd=.8;m.st='up';m.t=0;m.vx=m.vz=0;m.thrown=false;m.x=(P[0]+P[3])/2;m.z=(P[2]+P[5])/2;const ux=P[6]+P[9]-P[0]-P[3],uz=P[8]+P[11]-P[2]-P[5];m.yaw=Math.atan2(ux,uz);m.ry=height(m.x,m.z);m.sleep=0}
  cling(m,mt){const R=this.R,J=mt.J,S=mt.S,o=R();let pt;const sd=((m.x-J.O.x)*Math.cos(mt.yaw)-(m.z-J.O.z)*Math.sin(mt.yaw))>0?1:-1,X=V(),tmp=V(),tmp2=V();
    const leg=o<.35;if(leg){const i=(((m.x-J.O.x)*Math.sin(mt.yaw)+(m.z-J.O.z)*Math.cos(mt.yaw))>-.4*S?0:2)+(sd>0?0:1),h=.2+R()*.35;pt=(u,q)=>q.lerpVectors(J.ank[i],J.knee[i],h+u*.07)}
    else{const k=['O','ab0','ab1','ab2','ab3'][Math.floor(R()*5)],h=.14+R()*.12;pt=(u,q)=>{X.set(Math.cos(mt.yaw),0,-Math.sin(mt.yaw));return q.copy(J[k]).addScaledVector(X,sd*.27*S).addScaledVector(mt.fwd,u*.16*S).setY(J[k].y+h*S)}}
    this.toRag(m,'cling');m.tmr=3.5+R()*5;m.pin=()=>{pt(.5,tmp);pt(-.5,tmp2);return leg?[[WL,tmp,.55],[WR,tmp2,.55],[SL,tmp,.03],[SR,tmp2,.03]]:[[WL,tmp,.6],[WR,tmp2,.6],[HD,tmp,.02]]}}
  hold(m,mt){this.toRag(m,'held');const J=mt.J,a=V(),b=V();m.pin=()=>{a.copy(J.gripL);b.copy(J.gripR);a.lerp(b,.28);b.lerp(J.gripL,.28);return[[SL,a,.45],[SR,b,.45],[HL,a,.06],[HR,b,.06]]}}

  /* ───── 뼈 행렬을 텍스처로 */
  upload(){
    const D=this.tex.image.data;
    for(const m of this.men){if(m.sleep>1.2&&m.ko&&m.baked&&m.mv<.1)continue;m.baked=m.sleep>1.2;
      const P=m.P,s=m.s,o=m.i*NB*12;const G=i=>_g[i].set(P[i*3],P[i*3+1],P[i*3+2]);for(let i=0;i<NP;i++)G(i);
      const mh=_a.addVectors(_g[0],_g[1]).multiplyScalar(.5),ms=_b.addVectors(_g[2],_g[3]).multiplyScalar(.5);const Y=_y.subVectors(ms,mh).normalize();
      frame(_X1.subVectors(_g[0],_g[1]),Y,_M1);frame(_X2.subVectors(_g[2],_g[3]),Y,_M2);
      const put=(b,M,p,an)=>{const e=M.elements,k=o+b*12;const x=an[0]*s,y=an[1]*s,z=an[2]*s;const tx=p.x-(e[0]*x+e[3]*y+e[6]*z),ty=p.y-(e[1]*x+e[4]*y+e[7]*z),tz=p.z-(e[2]*x+e[5]*y+e[8]*z);
        D[k]=e[0]*s;D[k+1]=e[3]*s;D[k+2]=e[6]*s;D[k+3]=tx;D[k+4]=e[1]*s;D[k+5]=e[4]*s;D[k+6]=e[7]*s;D[k+7]=ty;D[k+8]=e[2]*s;D[k+9]=e[5]*s;D[k+10]=e[8]*s;D[k+11]=tz};
      put(0,_M1,mh,ANCH.pel);
      _X3.copy(_X1).normalize().add(_X2.clone().normalize());frame(_X3,Y,_M3);const e1=_M1.elements,sp=_c.set(e1[3],e1[4],e1[5]).multiplyScalar(.16*s).add(mh);put(1,_M3,sp,ANCH.spi);
      const e2=_M2.elements;_d.set(e2[3],e2[4],e2[5]).multiplyScalar(-.18*s).add(ms);put(2,_M2,_d,ANCH.che);
      // 머리
      const nk=_e.set(e2[3],e2[4],e2[5]).multiplyScalar(.065*s).add(ms),hy=_h.subVectors(_g[HD],nk).normalize(),hx=_X3.copy(_X2).normalize();
      if(m.look&&this.isUp(m)&&m.st!='up'){let a=wrapA(Math.atan2(m.look.x-m.x,m.look.z-m.z)-Math.atan2(e2[6],e2[8]));a=clamp(a,-1.1,1.1)*.85;m.hy=damp(m.hy||0,a,8,.016);hx.applyAxisAngle(hy,m.hy)}else m.hy=0;
      frame(hx,hy,_M3);put(3,_M3,nk,ANCH.hea);
      const cx=_X2.normalize(),px=_X1.normalize();
      for(const[a,e,w,b,sg,ref]of CH){const d1=_u.subVectors(_g[e],_g[a]).normalize(),d2=_v.subVectors(_g[w],_g[e]).normalize();const side=_w.crossVectors(d1,d2).multiplyScalar(sg).addScaledVector(ref?px:cx,ref?.22:.12);
        aim(d1,side,_M3,RINV[b]);put(b,_M3,_g[a],REST[a]);aim(d2,side,_M3,RINV[b+1]);put(b+1,_M3,_g[e],REST[e]);
        if(!ref){aim(d2,side,_M3,RINV[b+2]);put(b+2,_M3,_g[w],REST[w])}else{const t=w+2,d3=_u.subVectors(_g[t],_g[w]).normalize();aim(d3,side,_M3,RINV[b+2]);put(b+2,_M3,_g[w],REST[w])}}}
    this.tex.needsUpdate=true}
}
const CH=[[SL,EL,WL,4,-1,0],[SR,ER,WR,7,-1,0],[HL,KL,AL,10,1,1],[HR,KR,AR,13,1,1]];
const _g=[...Array(NP)].map(()=>V()),_a=V(),_b=V(),_c=V(),_d=V(),_e=V(),_h=V(),_u=V(),_v=V(),_w=V(),_y=V(),_X1=V(),_X2=V(),_X3=V(),_M1=new THREE.Matrix3(),_M2=new THREE.Matrix3(),_M3=new THREE.Matrix3(),_r=V(),_t=V(),_p=V(),_k=V(),_z1=V(),_x1=V(),_B=new THREE.Matrix3();
function frame(x,y,M){_x1.copy(x).addScaledVector(y,-x.dot(y));if(_x1.lengthSq()<1e-8)_x1.set(1,0,0);_x1.normalize();_z1.crossVectors(_x1,y);M.set(_x1.x,y.x,_z1.x,_x1.y,y.y,_z1.y,_x1.z,y.z,_z1.z)}
function aim(d,side,M,ri){_x1.copy(side).addScaledVector(d,-side.dot(d));if(_x1.lengthSq()<1e-9)_x1.set(.3,1,.2).addScaledVector(d,-d.dot(_x1));_x1.normalize();_z1.crossVectors(d,_x1);_B.set(_x1.x,_z1.x,d.x,_x1.y,_z1.y,d.y,_x1.z,_z1.z,d.z);M.multiplyMatrices(_B,ri)}

/* ───── 그리기 */
const SKINS=[0xf0c6a4,0xe3ae86,0xd19a6e,0xb57c50,0x8f5d3a,0x6b4128,0x4c2d1c,0xe8b791],TOPS=[0xe9e6de,0x2f4d72,0x8c2f28,0x3e5a3a,0x6f7379,0xc9a24a,0x23272e,0x7a8fa6,0xb9b39f,0x5a3a2a,0xa5502f,0x4b7a86,0xd8d2c2,0x88352f,0x394a5e],BOTS=[0x3d5573,0x2c3d55,0x56708e,0x8a7a5c,0x4a4438,0x2a2c31,0x6b5f48,0x7790a8],HAIRS=[0x15100c,0x2a1a10,0x4a2f1a,0x0c0b0b,0x6b4a2a,0x8d8a84,0x1e140e];
const SKIN_GLSL=`attribute float aI;attribute vec4 aSI;attribute vec4 aSW;uniform sampler2D uB;
mat4 bM(float b){int x=int(b+.5)*3,y=int(aI+.5);vec4 a=texelFetch(uB,ivec2(x,y),0),c=texelFetch(uB,ivec2(x+1,y),0),d=texelFetch(uB,ivec2(x+2,y),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
mat4 skM(){return bM(aSI.x)*aSW.x+bM(aSI.y)*aSW.y+bM(aSI.z)*aSW.z+bM(aSI.w)*aSW.w;}`;
export function crowdMaterial(tex,maps){
  const u={uB:{value:tex},...(maps?{uMask:{value:maps.mask},uAO:{value:maps.ao}}:{})};
  const mat=new THREE.MeshStandardMaterial({roughness:.85,...(maps?{normalMap:maps.normal,normalScale:new THREE.Vector2(1.4,1.4),side:THREE.DoubleSide}:{})});
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+SKIN_GLSL+`\nattribute vec3 cS,cT,cU,cP,cH;attribute vec4 cV;varying vec3 vS,vT,vU,vP,vH,vR;varying vec4 vV;${maps?'varying vec2 vUvM;':'attribute vec4 aMk;varying vec4 vMk;'}`)
      .replace('#include <beginnormal_vertex>','mat4 sk=skM();vec3 objectNormal=normalize(mat3(sk)*normal);\n#ifdef USE_TANGENT\nvec3 objectTangent=normalize(mat3(sk)*tangent.xyz);\n#endif\n')
      .replace('#include <begin_vertex>',`vec3 transformed=(sk*vec4(position,1.)).xyz;vS=cS;vT=cT;vU=cU;vP=cP;vH=cH;vV=cV;vR=position;${maps?'vUvM=uv;':'vMk=aMk;'}`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vS,vT,vU,vP,vH,vR;varying vec4 vV;'+(maps?'varying vec2 vUvM;uniform sampler2D uMask,uAO;':'varying vec4 vMk;')+GLSL_NOISE)
      .replace('#include <color_fragment>',`vec4 mk=${maps?'vec4(texture2D(uMask,vUvM).rgb,texture2D(uAO,vUvM).r)':'vMk'};float fine=${maps?'1.':'1.'};
       // 마스크: R=피부 G=윗옷 B=바지 A=가려짐(AO), 남는 값=머리카락/신발
       float rest=clamp(1.-mk.r-mk.g-mk.b,0.,1.);vec3 top=vT;float yy=vR.y*1.;float pt=vV.x;
       float ang=abs(vR.x)>.21?length(vR.xy-vec2(.185*sign(vR.x),1.43))*1.0:vR.y;float hx=abs(vR.x)>.21?atan(vR.z+.01,.06)*.08:vR.x;
       if(pt>.5&&pt<1.5){float st=smoothstep(.42,.5,abs(fract(ang*13.)-.5)*1.);st=step(.5,fract(ang*13.));top=mix(vT,vU,st);}
       else if(pt>1.5&&pt<2.5){float a=step(.55,fract(ang*9.)),b=step(.55,fract(hx*9.+.2));float a2=step(.9,fract(ang*9.+.3)),b2=step(.9,fract(hx*9.+.55));top=mix(vT,vU,(a+b)*.42);top=mix(top,vec3(.8),max(a2,b2)*.35);}
       else if(pt>2.5&&pt<3.5){top=mix(vT,vU,step(1.27,vR.y)*step(vR.y,1.37)*step(abs(vR.x),.2));}
       vec3 pan=vP*(.86+.28*vn3(vR*vec3(38.,9.,38.)));pan=mix(pan,pan*1.45+.02,smoothstep(.05,.0,abs(vR.y-.62))*.0+.28*smoothstep(.5,.8,vn3(vR*vec3(7.,5.,7.)+vV.y*9.)));
       vec3 sh=mix(vec3(.05,.035,.025),vec3(.55),step(.72,vV.z));vec3 hs=vR.y>1.?vH:sh;if(vR.y<.045&&vR.y<1.)hs=mix(hs,vec3(.03),.5);
       vec3 al=vS*(.94+.12*vn3(vR*30.))*mk.r+top*(.93+.14*vn3(vR*210.))*mk.g+pan*mk.b+hs*rest;
       if(vR.y>1.5&&vR.z>.04){ // 얼굴
         vec2 f=vec2(abs(vR.x),vR.y);float ey=smoothstep(.0135,.010,length((f-vec2(.032,1.653))*vec2(.72,1.45)));float ir=smoothstep(.0062,.0045,length(f-vec2(.032,1.653)));float br=smoothstep(.0052,.003,abs(f.y-1.676+.05*abs(f.x-.034)))*smoothstep(.024,.018,abs(f.x-.034));
         float lp=smoothstep(.0085,.005,abs(f.y-1.589))*smoothstep(.027,.02,f.x);float be=vV.w*smoothstep(1.615,1.585,f.y+.25*max(0.,.03-f.x)*0.)*smoothstep(1.50,1.53,f.y)*(1.-lp*.8);float mu=vV.w*smoothstep(.007,.004,abs(f.y-1.604))*smoothstep(.034,.026,f.x);
         al=mix(al,vS*vec3(.78,.50,.46),lp*.75*mk.r);al=mix(al,vH*.9,max(be,mu)*.82*mk.r);al=mix(al,vec3(.72,.70,.67),ey*mk.r);al=mix(al,vec3(.05,.03,.02),ir*mk.r);al=mix(al,vH*.8,br*.85*mk.r);}
       al*=mix(.35,1.,mk.a);
       float dirt=smoothstep(.42,.75,vn3(vR*5.+vV.y*31.)*.62+vn3(vR*19.)*.38+(.55-vR.y)*.16);al=mix(al,vec3(.105,.066,.036),dirt*.55);
       diffuseColor.rgb=al;`)
      .replace('#include <roughnessmap_fragment>',`float roughnessFactor=mix(.90,.50,mk.r);roughnessFactor=mix(roughnessFactor,.95,dirt*.6);`)
      .replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.45,1.,mk.a);')};
  mat.customProgramCacheKey=()=>'crowd'+(maps?1:0);
  const dep=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});dep.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+SKIN_GLSL).replace('#include <begin_vertex>','vec3 transformed=(skM()*vec4(position,1.)).xyz;')};
  return{mat,dep}}
export function crowdMesh(geo,ids,tex,maps,R,low){
  const g=new THREE.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);g.instanceCount=ids.length;
  const C=new THREE.Color(),col=(L)=>{const a=new Float32Array(ids.length*3);ids.forEach((_,i)=>{C.setHex(L[Math.floor(R()*L.length)]);const v=.85+R()*.3;a.set([C.r*v,C.g*v,C.b*v],i*3)});return new THREE.InstancedBufferAttribute(a,3)};
  g.setAttribute('aI',new THREE.InstancedBufferAttribute(new Float32Array(ids),1));g.setAttribute('cS',col(SKINS));g.setAttribute('cT',col(TOPS));g.setAttribute('cU',col(TOPS));g.setAttribute('cP',col(BOTS));g.setAttribute('cH',col(HAIRS));
  const v=new Float32Array(ids.length*4);ids.forEach((_,i)=>v.set([R()<.45?0:1+Math.floor(R()*3),R(),R(),R()<.4?1:0],i*4));g.setAttribute('cV',new THREE.InstancedBufferAttribute(v,4));
  const{mat,dep}=crowdMaterial(tex,maps),me=new THREE.Mesh(g,mat);me.customDepthMaterial=dep;me.frustumCulled=false;me.receiveShadow=true;me.castShadow=!maps;
  /* 화면에 보이는 사람만, 가까운 순서로 그린다 */
  const at=Object.values(g.attributes).filter(q=>q.isInstancedBufferAttribute),base=at.map(q=>q.array.slice()),L=ids.map((_,i)=>i),D=new Float32Array(ids.length);at.forEach(q=>q.setUsage(THREE.DynamicDrawUsage));
  /* 먼 사람(약 10m 밖)은 삼각형이 적은 모델로 */
  let at2=null,g2=null;if(low){g2=new THREE.InstancedBufferGeometry();g2.index=low.index;for(const k in low.attributes)g2.setAttribute(k,low.attributes[k]);for(const k in g.attributes)if(g.attributes[k].isInstancedBufferAttribute){const q=g.attributes[k].clone();q.setUsage(THREE.DynamicDrawUsage);g2.setAttribute(k,q)}g2.instanceCount=0;at2=Object.values(g2.attributes).filter(q=>q.isInstancedBufferAttribute);me.low=new THREE.Mesh(g2,mat);me.low.frustumCulled=false;me.low.receiveShadow=true}
  me.cull=(men,F,c)=>{let n=0;ids.forEach((id,i)=>{const P=men[id].P;SPH.center.set((P[0]+P[3]+P[12])/3,(P[1]+P[4]+P[13])/3,(P[2]+P[5]+P[14])/3);if(!F.intersectsSphere(SPH))return;D[i]=SPH.center.distanceToSquared(c);let k=n++;while(k>0&&D[L[k-1]]>D[i]){L[k]=L[k-1];k--}L[k]=i});
    let c1=n;if(g2){c1=0;while(c1<n&&D[L[c1]]<LOD2)c1++}const put=(at,s,e0)=>at.forEach((q,a)=>{const z=q.itemSize,A=q.array,B=base[a];for(let j=s;j<e0;j++)for(let e=0;e<z;e++)A[(j-s)*z+e]=B[L[j]*z+e];q.needsUpdate=true});put(at,0,c1);g.instanceCount=c1;if(g2){put(at2,c1,n);g2.instanceCount=n-c1}};return me}
const LOD2=10*10;
const SPH=new THREE.Sphere(new THREE.Vector3(),1.35);
/* 그림자는 단순한 몸으로 그려 가볍게 한다 */
export function crowdShadow(tex){const g=new THREE.InstancedBufferGeometry(),b=simpleBody(3,8);g.index=b.index;for(const k in b.attributes)g.setAttribute(k,b.attributes[k]);g.instanceCount=N;g.setAttribute('aI',new THREE.InstancedBufferAttribute(Float32Array.from({length:N},(_,i)=>i),1));const{dep}=crowdMaterial(tex,null),me=new THREE.Mesh(g,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));me.customDepthMaterial=dep;me.castShadow=true;me.frustumCulled=false;me.onBeforeRender=()=>{};return me}
/* 임시 몸(구운 모델이 없을 때) */
export function simpleBody(cs=6,rs=12){const p=[],n=[],si=[],sw=[],mk=[],ix=[];
  const tube=(a,b,ra,rb,bn,m,rz=1)=>{const A=V(...a),B=V(...b),g=new THREE.CapsuleGeometry(1,1,cs,rs);const base=p.length/3,d=B.clone().sub(A),L=d.length(),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),at=g.attributes.position;for(let i=0;i<at.count;i++){const y=at.getY(i),t=clamp(y+.5),r=lerp(ra,rb,t),e=y>.5?(y-.5)*r:y<-.5?(y+.5)*r:0;const w=V(at.getX(i)*r,t*L+e,at.getZ(i)*r*rz).applyQuaternion(q).add(A);p.push(w.x,w.y,w.z);const nn=V(g.attributes.normal.getX(i),g.attributes.normal.getY(i),g.attributes.normal.getZ(i)).applyQuaternion(q);n.push(nn.x,nn.y,nn.z);si.push(bn,0,0,0);sw.push(1,0,0,0);mk.push(...m,1)}for(let i=0;i<g.index.count;i++)ix.push(base+g.index.getX(i))};
  const R=REST,sk=[1,0,0],tp=[0,1,0],bt=[0,0,1],ot=[0,0,0];tube([0,.92,0],[0,1.0,0],.135,.13,0,bt,.8);tube([0,1.05,0],[0,1.15,0],.135,.14,1,tp,.75);tube([0,1.24,0],[0,1.38,0],.155,.15,2,tp,.72);tube([0,1.46,0],[0,1.55,.01],.055,.055,3,sk);tube([0,1.60,.02],[0,1.68,.01],.075,.088,3,sk);tube([0,1.68,-.01],[0,1.70,-.012],.095,.09,3,ot);
  for(const q of[0,1]){tube(R[SL+q],R[EL+q],.062,.048,4+q*3,tp);tube(R[EL+q],R[WL+q],.044,.032,5+q*3,sk);const d=V(...R[WL+q]).sub(V(...R[EL+q])).normalize().multiplyScalar(.12).add(V(...R[WL+q]));tube(R[WL+q],[d.x,d.y,d.z],.036,.03,6+q*3,sk);tube(R[HL+q],R[KL+q],.088,.062,10+q*3,bt);tube(R[KL+q],R[AL+q],.06,.045,11+q*3,bt);tube(R[AL+q],R[TL+q],.045,.04,12+q*3,ot)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('aSI',new THREE.Float32BufferAttribute(si,4));g.setAttribute('aSW',new THREE.Float32BufferAttribute(sw,4));g.setAttribute('aMk',new THREE.Float32BufferAttribute(mk,4));g.setIndex(ix);return g}
