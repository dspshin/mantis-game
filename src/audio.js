// 모든 소리는 코드로 합성한다: 숲, 발소리, 타격, 외침, 북 장단
import {clamp,rng} from './util.js';
export class Audio3{
  constructor(){this.ok=false;this.m=false;this.last={}}
  start(){if(this.ok){this.ctx.resume();this.mus.gain.setTargetAtTime(.34,this.ctx.currentTime,.5);return}const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=this.ctx=new C();this.ok=true;const R=rng(5),sr=c.sampleRate;
    this.out=c.createGain();this.out.gain.value=.8;const cp=c.createDynamicsCompressor();cp.threshold.value=-14;cp.ratio.value=5;cp.attack.value=.003;this.out.connect(cp).connect(c.destination);
    const nb=this.nb=c.createBuffer(1,sr*3,sr),d=nb.getChannelData(0);let b0=0,b1=0,b2=0;for(let i=0;i<d.length;i++){const w=R()*2-1;b0=.99765*b0+w*.099;b1=.963*b1+w*.2965;b2=.57*b2+w*1.0527;d[i]=(b0+b1+b2+w*.1848)*.16}
    const ir=c.createBuffer(2,sr*1.3,sr);for(let k=0;k<2;k++){const q=ir.getChannelData(k);for(let i=0;i<q.length;i++)q[i]=(R()*2-1)*Math.exp(-i/sr*5.2)*(i<sr*.012?0:1)}this.rv=c.createConvolver();this.rv.buffer=ir;const rg=c.createGain();rg.gain.value=.22;this.rv.connect(rg).connect(this.out);this.fx=c.createGain();this.fx.connect(this.out);this.fx.connect(this.rv);
    // 숲: 바람과 풀벌레
    const wi=this.loop(.10,'lowpass',520),lf=c.createOscillator(),lg=c.createGain();lf.frequency.value=.11;lg.gain.value=.05;lf.connect(lg).connect(wi.gain);lf.start();
    const ci=c.createGain();ci.gain.value=.010;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=5200;bp.Q.value=9;const tr=c.createOscillator(),tg=c.createGain(),am=c.createGain();am.gain.value=.5;tr.type='square';tr.frequency.value=23;tg.gain.value=.5;tr.connect(tg).connect(am.gain);tr.start();const ns=c.createBufferSource();ns.buffer=nb;ns.loop=true;ns.connect(bp).connect(am).connect(ci).connect(this.out);ci.gain.value=.30;ns.start();
    // 군중 웅성거림
    this.crowd=this.loop(.0,'bandpass',620,1.1);this.mus=c.createGain();this.mus.gain.value=.34;this.mus.connect(this.out);this.mus.connect(this.rv);this.nt=c.currentTime+.3;this.st=0;this.int=setInterval(()=>this.seq(),60)}
  loop(g,t,f,q=.7){const c=this.ctx,s=c.createBufferSource();s.buffer=this.nb;s.loop=true;const b=c.createBiquadFilter();b.type=t;b.frequency.value=f;b.Q.value=q;const a=c.createGain();a.gain.value=g;s.connect(b).connect(a).connect(this.out);s.start(0,Math.random()*2);return a}
  noise(t,d,g,type,f0,f1,q=.8,dst=this.fx){const c=this.ctx,s=c.createBufferSource();s.buffer=this.nb;s.playbackRate.value=.8+Math.random()*.5;const b=c.createBiquadFilter();b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f0,t);b.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+d);const a=c.createGain();a.gain.setValueAtTime(.0001,t);a.gain.exponentialRampToValueAtTime(g,t+Math.min(.02,d*.25));a.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b).connect(a).connect(dst);s.start(t,Math.random()*2,d+.05)}
  tone(t,d,g,f0,f1,type='sine',dst=this.fx){const c=this.ctx,o=c.createOscillator(),a=c.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+d);a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(a).connect(dst);o.start(t);o.stop(t+d+.02)}
  voice(t,g,p=1,len=.35){const c=this.ctx,o=c.createOscillator(),a=c.createGain(),f=(95+Math.random()*85)*p;o.type='sawtooth';o.frequency.setValueAtTime(f*1.25,t);o.frequency.exponentialRampToValueAtTime(f*(1.5+Math.random()*.5),t+len*.25);o.frequency.exponentialRampToValueAtTime(f*.7,t+len);a.gain.setValueAtTime(.0001,t);a.gain.exponentialRampToValueAtTime(g,t+.03);a.gain.exponentialRampToValueAtTime(.0001,t+len);const V=[[700,1150],[560,900],[620,1700]][Math.floor(Math.random()*3)];for(const F of V){const b=c.createBiquadFilter();b.type='bandpass';b.frequency.value=F*(.92+Math.random()*.16);b.Q.value=7;o.connect(b).connect(a)}const n=c.createBufferSource();n.buffer=this.nb;const nb=c.createBiquadFilter();nb.type='bandpass';nb.frequency.value=1500;const ng=c.createGain();ng.gain.value=.10;n.connect(nb).connect(ng).connect(a);a.connect(this.fx);o.start(t);o.stop(t+len+.05);n.start(t,Math.random(),len)}
  play(n,v=1,m){if(!this.ok||this.m)return;const t=this.ctx.currentTime+.001,gap={step:.045,hit:.03,thud:.05,punch:.06,ko:.09}[n]||0;if(t-(this.last[n]||-1)<gap)return;this.last[n]=t;const r=Math.random;
    switch(n){case'step':this.noise(t,.11,.20*v,'lowpass',420,90);this.tone(t,.08,.16*v,75,42);this.noise(t+.01,.09,.06*v,'highpass',2600,4200);break;
      case'swing':this.noise(t+.05,.20,.42,'bandpass',500*v,2100*v,1.6);this.noise(t+.10,.10,.14,'highpass',3000,6000);break;
      case'hit':this.noise(t,.10,.75*v,'lowpass',1900,160);this.tone(t,.16,.62*v,150,46);if(r()<.55)this.voice(t+.02,.50,.9+r()*.5,.25+r()*.25);break;
      case'snap':this.noise(t,.05,.7,'highpass',1800,3600);this.tone(t,.10,.4,230,70);this.voice(t+.03,.55,1.25,.5);break;
      case'punch':this.noise(t,.06,.16,'lowpass',900,200);this.tone(t,.05,.10,140,80);if(r()<.18)this.voice(t,.20,1,.16);break;
      case'thud':this.tone(t,.17,.45*v,92,36);this.noise(t,.15,.38*v,'lowpass',520,80);break;
      case'slam':this.tone(t,.75,1.0,78,24);this.noise(t,.55,.95,'lowpass',1100,50);this.noise(t+.03,.8,.22,'highpass',1800,600);break;
      case'throw':this.noise(t,.38,.55,'bandpass',380,1700,1.2);this.voice(t+.04,.6,1.45,.85);break;
      case'leap':this.noise(t,.3,.5,'lowpass',700,120);for(let i=0;i<14;i++)this.noise(t+.05+i*.042,.032,.18,'bandpass',850,420,2);break;
      case'hiss':this.noise(t,1.0*v,.62,'bandpass',4200,1700,.9);this.noise(t+.05,.8*v,.35,'highpass',5200,3000);this.tone(t,.55,.45,62,34,'triangle');for(let i=0;i<22*v;i++)this.noise(t+i*.024,.02,.26,'bandpass',1200,800,2);break;
      case'ko':if(r()<.5)this.voice(t+.05,.28,.8,.5);break;case'no':this.tone(t,.1,.12,180,120,'triangle');break;
      case'win':[0,3,7,12,15].forEach((s,i)=>this.pluck(t+.5+i*.17,146.8*2**(s/12),.5));break;case'lose':[7,5,3,0,-5].forEach((s,i)=>this.pluck(t+.3+i*.26,110*2**(s/12),.5));break}}
  pluck(t,f,g){const c=this.ctx;for(const[k,a]of[[1,1],[2.01,.4],[3.9,.12]])this.tone(t,1.1/k,g*.3*a,f*k,f*k*.997,'triangle',this.mus)}
  /* 북과 나무통 장단 + 낮은 현: 남은 사람이 줄수록 빨라진다 */
  seq(){const c=this.ctx;if(!window.__g||c.state!='running')return;const G=window.__g.G,on=G.state=='play';const al=window.__g.C.alive,hot=clamp(1-al/100);this.crowd.gain.setTargetAtTime(on?.05+.16*(al/100):.03,c.currentTime,.4);while(this.nt<c.currentTime+.16){const bpm=100+hot*34,s16=15/bpm,t=this.nt,i=this.st%32,b=Math.floor(this.st/32)%4;if(on){const D=(f,g,d=.28)=>{this.tone(t,d,g,f*1.5,f,'sine',this.mus);this.noise(t,.03,g*.4,'bandpass',900,400,1,this.mus)};
        if([0,6,10,16,22,26].includes(i))D(56,.95,.42);if([4,12,20,28,30].includes(i))D(108,.5);if(b%2&&[14,15,29,31].includes(i))D(150,.35,.16);if(i%2==0)this.noise(t,.035,.07+.05*(i%4==2),'highpass',5200,7000,1,this.mus);if([3,7,11,19,23].includes(i))this.tone(t,.05,.16,i%8==3?760:610,540,'triangle',this.mus);
        const L=[0,0,-2,3][b];if(i%8==0||i==14){const f=73.4*2**(L/12);this.tone(t,s16*6,.26,f,f*.99,'sawtooth',this.lp??=this.mk())}if(hot>.25&&(i==0||i==12||i==18))this.pluck(t,293.7*2**(([0,3,5][(i/6|0)%3]+L)/12),.34)}
      this.nt+=s16;this.st++}}
  mk(){const b=this.ctx.createBiquadFilter();b.type='lowpass';b.frequency.value=340;b.connect(this.mus);return b}
  mute(){if(!this.ok)return;this.m=!this.m;this.out.gain.setTargetAtTime(this.m?0:.8,this.ctx.currentTime,.03)}
  pause(p){if(this.ok)p?this.ctx.suspend():this.ctx.resume()}
}
