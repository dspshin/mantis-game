// 규칙: 조작, 공격 판정, 체력·기세, 승패
import * as THREE from 'three';import {clamp,lerp,smooth,damp,wrapA,DEG,Spring} from './util.js';import {height,ARENA} from './terrain.js';import {ACTS} from './mantis.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),t1=V(),t2=V();
export class Game{
  constructor(M,C,fx,cam,audio){Object.assign(this,{M,C,fx,cam,audio});this.state='title';this.cy=.5;this.cp=.2;this.cd=8.6;this.inp={x:0,z:0,run:false};this.shk=0;this.ts=1;this.stop=0;this.cpos=V();this.ctar=V();this.bot=false;this.sY=new Spring(0,1.7,1);this.fov=50;this.reset()}
  reset(){this.C.reset();this.M.reset(0,0,0);this.hp=100;this.rage=30;this.sta=1;this.combo=0;this.last=-9;this.time=0;this.buf=null;this.held=null;this.target=null;this.kos=0;this.dmgF=0;this.lastKO=-9;this.chain=0;this.best=0;this.leap=null;this.end=0;this.stop=0;this.cy=Math.PI;this.cp=.24;this.snapCam=true;this.M.look=null;this.M.clap.L=this.M.clap.R=null}
  start(){this.reset();this.state='play';this.audio.start?.()}
  press(a){if(this.state=='play')this.buf={a,t:.28}}
  shake(x){this.shk=Math.min(1.3,this.shk+x)}
  near(r,ang=Math.PI,yaw=this.M.yaw){let b=null,bs=1e9;for(const m of this.C.men){if(!this.C.isUp(m))continue;const dx=m.x-this.M.pos.x,dz=m.z-this.M.pos.z,d=Math.hypot(dx,dz);if(d>r)continue;const a=Math.abs(wrapA(Math.atan2(dx,dz)-yaw));if(a>ang)continue;const s=d*(1+a*1.1);if(s<bs){bs=s;b=m}}return b}
  aimYaw(r){const ax=this.inp.x||this.inp.z?Math.atan2(this.inp.wx,this.inp.wz):this.cy;const m=this.near(r,1.15,ax)||this.near(r*.8,1.2)||this.near(r*.8);return m?Math.atan2(m.x-this.M.pos.x,m.z-this.M.pos.z):ax}
  act(a){const M=this.M;if(M.flying||M.dead)return false;
    if(a=='light'){if(!M.can())return false;this.face=this.aimYaw(6.2);if(M.holding){M.play('slam');this.hits=new Set();return true}
      const n=this.time-this.last<.95?this.combo%3:0;this.combo=n+1;M.play(['slashL','slashR','chop'][n]);this.hits=new Set();this.last=this.time+(n==2?.5:.3);this.audio.play('swing',n==2?.8:1);return true}
    if(a=='grab'){if(!M.can())return false;if(M.holding){this.face=this.aimYaw(16);M.play('throw');this.audio.play('swing',.7);return true}this.face=this.aimYaw(6.8);M.play('grab');this.hits=new Set();this.target=this.near(6.6,1.3,this.face);this.audio.play('swing',1.3);return true}
    if(a=='leap'){if(!M.can()&&M.aname!='threat')return false;this.leap={yaw:this.inp.x||this.inp.z?Math.atan2(this.inp.wx,this.inp.wz):M.yaw};this.face=this.leap.yaw;M.play('crouch');return true}
    if(a=='threat'){if(!M.can()||this.rage<35)return this.rage>=35?false:(this.audio.play('no'),true);this.rage-=35;M.play('threat');this.hits=new Set();this.drop(4);return true}}
  drop(p=3){const m=this.held;if(!m)return;this.held=null;this.M.holding=false;m.pin=null;this.C.hit(m,Math.sin(this.M.yaw),.3,Math.cos(this.M.yaw),p,20,.5,'throw')}
  strike(m,dx,dy,dz,p,d,spin){if(this.hits?.has(m))return;this.hits?.add(m);const l=Math.hypot(dx,dz)||1;this.C.hit(m,dx/l,dy,dz/l,p,d,spin);if(!this.M.act||this.M.aname!='threat')this.rage=Math.min(100,this.rage+2.4);this.stop=Math.max(this.stop,.035+.004*p);this.shake(.10+.015*p);this.audio.play('hit',.8+p*.04,m);if(this.fx)for(let i=0;i<3;i++)this.fx.puff(m.P[6],m.P[7]-.2,m.P[8],{vx:dx*1.5,vy:.5,vz:dz*1.5,s:.35,g:1.5,l:.6,a:.26})}
  blast(x,z,r,p,d,up=.55){let n=0;for(const m of this.C.men){if(m.st=='held')continue;const dx=m.x-x,dz=m.z-z,q=Math.hypot(dx,dz);if(q>r)continue;if(m.ko&&m.st=='rag'){if(q<r*.8){const k=(1-q/r);m.sleep=0;for(let i=0;i<15;i++){m.Q[i*3]-=dx/(q+.1)*k*p*.35/60;m.Q[i*3+1]-=k*p*.5/60;m.Q[i*3+2]-=dz/(q+.1)*k*p*.35/60}}continue}const k=1-.55*q/r;this.hits?.delete(m);this.strike(m,dx,up*(1.2-q/r*.5),dz,p*k,d*k,1);n++}return n}
  update(dt0){
    const M=this.M,C=this.C,play=this.state=='play';let dt=dt0;if(this.stop>0){this.stop-=dt0;dt*=.08}dt*=this.ts;this.ts=damp(this.ts,this.state=='over'&&this.end<1.6?.35:1,4,dt0);if(play||this.state=='over'||this.state=='title')this.time+=dt;
    if(this.bot&&play)this.think(dt);
    // 입력 → 이동
    const I=this.inp,c=Math.cos(this.cy),s=Math.sin(this.cy);let wx=I.z*s-I.x*c,wz=I.z*c+I.x*s;const il=Math.hypot(wx,wz);if(il>1){wx/=il;wz/=il}I.wx=wx;I.wz=wz;
    if(play&&!M.dead){
      if(this.buf){this.buf.t-=dt0;if(this.act(this.buf.a)||this.buf.t<0)this.buf=null}
      const cl=C.men.reduce((n,m)=>n+(m.st=='cling'),0);this.clings=cl;
      const busy=M.act&&M.at<(M.act.cancel??0);let sp=I.run&&this.sta>0&&!M.holding?10.2:M.holding?4.2:5.0;sp*=1-Math.min(.4,cl*.045);if(busy)sp*=M.aname=='threat'?0:.28;if(M.aname=='crouch'&&M.act)sp=0;
      const running=I.run&&il>.1&&!busy&&!M.holding;this.sta=clamp(this.sta+(running&&this.sta>0?-dt*.24:dt*.22),I.run?-.0:0,1);if(this.sta<=0)this.sta=-.35;
      if(!M.flying){const tx=wx*sp,tz=wz*sp,l=il>.1?5:8;M.vel.x=damp(M.vel.x,tx,l,dt);M.vel.z=damp(M.vel.z,tz,l,dt);
        let ty=M.yaw;if(busy||(M.act&&M.aname=='crouch'))ty=this.face??M.yaw;else if(il>.1)ty=Math.atan2(wx,wz);const da=wrapA(ty-M.yaw),mw=busy?8:lerp(3.6,2.7,smooth(5,10,Math.hypot(M.vel.x,M.vel.z)));M.w=damp(M.w,clamp(da*(busy?15:7),-mw,mw),busy?22:12,dt);
        // 몸이 향한 쪽으로 걸어 나간다 (옆으로 미끄러지지 않게)
        const sv=Math.hypot(M.vel.x,M.vel.z);if(sv>.3&&!busy){const k=smooth(1.9,.3,Math.abs(da));M.vel.x*=lerp(.90,1,k);M.vel.z*=lerp(.90,1,k)}}
      // 질주 들이받기
      const v=Math.hypot(M.vel.x,M.vel.z);if(v>6.4&&!M.flying&&!busy)for(const m of C.men)if(C.isUp(m)){t1.set(m.x-M.pos.x,0,m.z-M.pos.z);const f=t1.x*Math.sin(M.yaw)+t1.z*Math.cos(M.yaw),q=Math.abs(t1.x*Math.cos(M.yaw)-t1.z*Math.sin(M.yaw));if(f>-.8&&f<2.9&&q<1.25){this.hits=null;const sd=(t1.x*Math.cos(M.yaw)-t1.z*Math.sin(M.yaw))>0?1:-1;this.strike(m,Math.sin(M.yaw)+Math.cos(M.yaw)*sd*.65,.42,Math.cos(M.yaw)-Math.sin(M.yaw)*sd*.65,v*.85,18,.9);this.stop=Math.min(this.stop,.02)}}
    }else if(!M.flying){M.vel.multiplyScalar(Math.exp(-6*dt));M.w=damp(M.w,0,6,dt)}
    this.actions(dt);
    // 이동 적용
    if(M.flying){M.vy-=21*dt;M.pos.y+=M.vy*dt;M.pos.x+=M.vel.x*dt;M.pos.z+=M.vel.z*dt;M.w=damp(M.w,0,5,dt);const g=height(M.pos.x,M.pos.z);if(M.pos.y<=g+.1&&M.vy<0)this.landed()}else{M.pos.x+=M.vel.x*dt;M.pos.z+=M.vel.z*dt}
    const r=Math.hypot(M.pos.x,M.pos.z);if(r>ARENA-4){M.pos.x*=(ARENA-4)/r;M.pos.z*=(ARENA-4)/r}
    M.yaw=wrapA(M.yaw+M.w*dt);
    const n=play?this.near(13,1.5):null;M.look=n?t2.set(n.P[12],n.P[13],n.P[14]):null;
    M.update(dt);C.update(dt,M,play&&this.time>1.2);
    for(const e of M.events)if(e.n=='step'&&this.fx){this.fx.step(e.p,e.v);this.audio.play('step',.5+e.v*.05);this.onStep?.(e.p,e.v)}M.events.length=0;
    for(const e of C.events){if(e.n=='punch'&&play&&!M.dead){this.damage({punch:.65,kick:.8,club:1.1,grab:.5}[e.k]||.65);this.audio.play('punch',1,e.m)}else if(e.n=='gnaw'&&play)this.hp-=e.d*.85;else if(e.n=='thud'){this.fx?.burst(e.m.x,e.m.z,clamp(e.v*.055,.15,.9));this.audio.play('thud',clamp(e.v*.1,.2,1),e.m);this.onBody?.(e.m,e.v)}else if(e.n=='bump'){this.audio.play('hit',.7,e.m);this.rage=Math.min(100,this.rage+2)}
      else if(e.n=='ko'){this.kos++;this.hp=Math.min(100,this.hp+.4);this.chain=this.time-this.lastKO<1.6?this.chain+1:1;this.best=Math.max(this.best,this.chain);this.lastKO=this.time;this.onKO?.(this.chain);this.audio.play('ko',1,e.m)}}C.events.length=0;
    if(play){if(this.hp<=0){this.hp=0;this.finish(false)}else if(C.alive<=0)this.finish(true)}
    if(this.state=='over'){this.end+=dt0;if(this.win&&this.end>2.4&&!M.act&&!M.flying&&!this.gr){this.gr=true;M.play(this.end<4?'threat':'groom')}if(this.win&&!M.act&&this.end>5.5)M.play('groom')}
    if(this.fx)this.fx.update(dt,this.cam.position);this.camera(dt0,dt)}
  damage(d){this.hp-=d;this.dmgF=1;this.hurtA=(this.hurtA||0)+d;if(this.hurtA>9&&!this.M.act&&!this.M.flying){this.hurtA=0;this.M.play('hurt');this.audio.play('hiss',.5);this.shake(.2)}}
  finish(w){this.state='over';this.win=w;this.end=0;this.gr=false;this.ts=.3;if(!w){this.drop();this.M.dead=true;this.M.act=null;this.audio.play('lose')}else this.audio.play('win');this.onEnd?.(w)}
  actions(dt){const M=this.M,C=this.C,a=M.act;if(!a)return;const t=M.at,n=M.aname,f=M.fired,fx=Math.sin(M.yaw),fz=Math.cos(M.yaw),J=M.J;
    if(n=='slashL'||n=='slashR'){if(t>a.hit[0]-.02&&t<a.hit[1]+.03){const s=n=='slashL'?'L':'R',sg=s=='L'?1:-1,A=J['el'+s],B=J['tp'+s];for(const m of C.men){if(!(C.isUp(m)||m.st=='cling'&&false))continue;const dx=B.x-A.x,dz=B.z-A.z,l=dx*dx+dz*dz,u=clamp(((m.x-A.x)*dx+(m.z-A.z)*dz)/l,0,1.06),q=Math.hypot(m.x-A.x-dx*u,m.z-A.z-dz*u);if(q<.85)this.strike(m,fx*.75-Math.cos(M.yaw)*sg*.85,.34,fz*.75+Math.sin(M.yaw)*sg*.85,9.2,36,1.2)}}}
    if(n=='chop'&&t>.325&&!f.h){f.h=1;t1.addVectors(J.tpL,J.tpR).multiplyScalar(.5);this.hits=new Set();this.blast(t1.x,t1.z,3.1,10.5,72,.75);this.fx?.burst(t1.x,t1.z,1.9);this.fx?.ring(t1.x,t1.z,3.1);this.shake(.75);this.audio.play('slam',1);this.onSlam?.(t1.x,t1.z,2.2)}
    if(n=='grab'){const m=this.target;if(m&&!M.holding){const ok=C.isUp(m);if(ok&&t<.235){const w=smooth(.06,.16,t),cl=smooth(.165,.215,t);C.center(m,t1);t1.y+=.12;const s=M.S;for(const q of['L','R'])M.clap[q]={p:(M.clap[q]?.p||V()).copy(t1),w,close:cl};if(t>.2){if(J.grip.distanceTo(t1)<1.75){C.hold(m,M);m.thrown=false;this.held=m;M.holding=true;this.stop=.05;this.shake(.18);this.audio.play('snap',1,m)}else this.target=null}}}
      if(M.holding||!m){for(const q of['L','R'])if(M.clap[q]){M.clap[q].w=Math.max(0,M.clap[q].w-dt*7);if(!M.clap[q].w)M.clap[q]=null}}
      if(t>a.hit[0]&&t<a.hit[1]+.04&&!this.held)for(const o of C.men)if(C.isUp(o)&&o!==m&&Math.hypot(o.x-J.grip.x,o.z-J.grip.z)<.8)this.strike(o,fx,.3,fz,6,22,.7)}
    else for(const q of['L','R'])M.clap[q]=null;
    if(n=='throw'&&t>a.rel&&!f.r){f.r=1;const m=this.held;if(m){this.held=null;M.holding=false;m.pin=null;m.thrown=true;const tg=this.near(18,.5);let dx=fx,dz=fz;if(tg){dx=tg.x-M.pos.x;dz=tg.z-M.pos.z;const l=Math.hypot(dx,dz);dx/=l;dz/=l}for(let i=0;i<45;i++)m.Q[i]=m.P[i];C.hit(m,dx,.17,dz,20,80,1.1,'throw');this.shake(.3);this.audio.play('throw',1,m);this.rage=Math.min(100,this.rage+6)}}
    if(n=='slam'&&t>a.rel&&!f.r){f.r=1;const m=this.held;if(m){this.held=null;M.holding=false;m.pin=null;C.hit(m,fx,-.8,fz,9,130,.6,'throw');t1.copy(J.grip);this.hits=new Set([m]);this.blast(t1.x,t1.z,3.4,10.5,62,.8);this.fx?.burst(t1.x,t1.z,2.1);this.fx?.ring(t1.x,t1.z,3.3);this.shake(.85);this.audio.play('slam',1);this.onSlam?.(t1.x,t1.z,2.4)}}
    if(n=='threat'&&t>.28&&!f.h){f.h=1;this.hits=new Set();this.shake(.55);this.audio.play('hiss',1);this.fx?.ring(M.pos.x,M.pos.z,5.2);for(const m of C.men){const dx=m.x-M.pos.x,dz=m.z-M.pos.z,d=Math.hypot(dx,dz);if(m.st=='cling'){m.pin=null;C.hit(m,dx/(d||1),.8,dz/(d||1),8.5,30,1);continue}if(!C.isUp(m))continue;if(d<5.4)this.strike(m,dx,.5,dz,9.5-d*.7,24,1);else if(d<12){m.st='flee';m.t=0;m.ft=2.2+Math.random()*2.6;m.go=false}}this.stop=.07}
    if(n=='crouch'&&t>.17&&!f.h){f.h=1;const q=this.leap.yaw;M.act=null;M.flying=true;M.vy=8.9;M.pos.y+=.15;const v=this.inp.x||this.inp.z?12:9.5;M.vel.set(Math.sin(q)*v,0,Math.cos(q)*v);this.audio.play('leap',1);this.fx?.burst(M.pos.x,M.pos.z,1.2,-Math.sin(q)*.6,-Math.cos(q)*.6);for(const m of C.men)if(m.st=='cling'&&Math.random()<.6){m.pin=null;C.hit(m,-Math.sin(q),.3,-Math.cos(q),4,25,1)}}}
  landed(){const M=this.M;M.flying=false;M.pos.y=height(M.pos.x,M.pos.z);for(const f of M.feet){M.homeW(f.l,f.p);f.sw=false}M.sp.by.v=-5;M.vel.multiplyScalar(.28);M.play('land');this.face=M.yaw;this.hits=new Set();this.blast(M.pos.x+Math.sin(M.yaw)*.8,M.pos.z+Math.cos(M.yaw)*.8,4.4,10.5,44,.7);this.fx?.burst(M.pos.x,M.pos.z,2);this.fx?.ring(M.pos.x,M.pos.z,4.2);this.shake(.95);this.audio.play('slam',1.1);this.onSlam?.(M.pos.x,M.pos.z,3)}
  camera(dt0,dt){const M=this.M,cam=this.cam;this.shk*=Math.exp(-5.5*dt0);const v=Math.hypot(M.vel.x,M.vel.z);
    if(this.state=='title'){this.cy=M.yaw+Math.PI*.80+Math.sin(performance.now()*.00009)*.35;this.cp=.10}else if(this.state=='over'){this.cy+=dt0*.16;this.cp=damp(this.cp,.20,2,dt0)}
    const y=this.sY.step(M.pos.y,dt0),tx=M.pos.x+M.vel.x*.12,tz=M.pos.z+M.vel.z*.12,d=(this.state=='title'?6.4:this.cd)+(M.flying?1.2:0)+v*.09,T=t1.set(tx,y+(this.state=='title'?2.0:2.15),tz);if(this.snapCam){this.sY.x=M.pos.y;this.ctar.copy(T)}const k=1-Math.exp(-9*dt0);this.ctar.lerp(T,k);
    const cp=Math.cos(this.cp),q=t2.set(this.ctar.x-Math.sin(this.cy)*cp*d,this.ctar.y+Math.sin(this.cp)*d+.35,this.ctar.z-Math.cos(this.cy)*cp*d);const r=Math.hypot(q.x,q.z),mr=ARENA-.2;if(r>mr){q.x*=mr/r;q.z*=mr/r}const g=height(q.x,q.z)+.55;if(q.y<g)q.y=g;
    cam.position.copy(q);this.snapCam=false;const t=performance.now()*.001,S=this.shk*this.shk*.34;cam.position.x+=Math.sin(t*41)*S;cam.position.y+=Math.sin(t*53+1)*S;cam.position.z+=Math.sin(t*47+2)*S;cam.lookAt(this.ctar.x+Math.sin(this.cy)*1.3,this.ctar.y-.15,this.ctar.z+Math.cos(this.cy)*1.3);cam.rotateZ(Math.sin(t*37)*S*.05);
    this.fov=damp(this.fov,(this.state=='title'?38:50)+smooth(6,11,v)*9,5,dt0);if(Math.abs(cam.fov-this.fov)>.01){cam.fov=this.fov;cam.updateProjectionMatrix()}}
  /* 시험용 자동 조종 */
  think(dt){const M=this.M,I=this.inp;this.bt=(this.bt||0)-dt;const m=this.near(60);if(!m){I.x=I.z=0;if(M.holding&&this.bt<0){this.bt=.2;this.press('light')}return}const d=Math.hypot(m.x-M.pos.x,m.z-M.pos.z),y=Math.atan2(m.x-M.pos.x,m.z-M.pos.z);this.cy=wrapA(this.cy+wrapA(y-this.cy)*Math.min(1,dt*1.6));const go=d>3.2?1:0;const rel=wrapA(y-this.cy);I.z=Math.cos(rel)*go;I.x=-Math.sin(rel)*go;I.run=d>9;
    if(this.bt<0){this.bt=.16;if((this.clings||0)>4&&this.rage>=35)this.press('threat');else if(M.holding)this.press(Math.random()<.6?'grab':'light');else if(d<4.6)this.press(Math.random()<.16?'grab':Math.random()<.05?'leap':'light');else if(d>7&&d<12&&Math.random()<.1)this.press('leap')}}
}
