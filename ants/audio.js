// 개미판 소리: 사람 목소리 대신 껍질 소리와 떼 지어 사각거리는 소리
import {Audio3} from '../src/audio.js';
export class AntAudio extends Audio3{
  start(){const first=!this.ok;super.start();if(first&&this.ok){this.crowd.disconnect();this.crowd=this.loop(0,'bandpass',3600,.9)}}
  voice(t,g,p=1,len=.3){const n=3+Math.round(len*14);for(let i=0;i<n;i++)this.noise(t+i*.017+Math.random()*.008,.016,g*.5*(1-i/n*.6),'bandpass',(2300+Math.random()*1500)*p,(1500+Math.random()*600)*p,3)}
  ant(n,m){if(!this.ok||this.m)return;const t=this.ctx.currentTime+.001,gap={nip:.07,snap:.05,spit:.06,sizzle:.08}[n]||0;if(t-(this.last['a'+n]||-1)<gap)return;this.last['a'+n]=t;
    if(n=='nip'){this.noise(t,.03,.16,'highpass',2600,4200);this.tone(t,.03,.07,420,190)}
    else if(n=='snap'){this.noise(t,.045,.6,'highpass',1700,3800);this.tone(t,.09,.34,260,80);this.noise(t+.03,.10,.3,'lowpass',900,140)}
    else if(n=='spit')this.noise(t,.20,.30,'bandpass',1400,4600,2);
    else if(n=='sizzle'){this.noise(t,.5,.22,'highpass',5200,7600);this.noise(t,.07,.3,'lowpass',1300,300)}
    else if(n=='call'){for(let i=0;i<40;i++)this.noise(t+i*.030,.026,.34*Math.sin(Math.PI*(i+1)/42),'bandpass',820+i*9,560,4);this.tone(t,1.1,.35,70,44,'triangle')}
    else if(n=='honey'){this.noise(t,.16,.5,'lowpass',900,180);[0,4,7].forEach((s,i)=>this.tone(t+.05+i*.06,.25,.13,523*2**(s/12),523*2**(s/12),'triangle'))}
    else if(n=='horn'){for(const[f,g]of[[55,.5],[82.4,.35],[110,.2]])this.tone(t,1.6,g,f,f*.97,'sawtooth',this.lp??=this.mk())}}
  /* 음악은 '남은 수 ÷ 100'을 쓰므로 300마리에 맞춰 준다 */
  seq(){const g=window.__g;if(!g)return;const C=g.C,a=C.alive;C.alive=a/3;try{super.seq()}finally{C.alive=a}}
}
