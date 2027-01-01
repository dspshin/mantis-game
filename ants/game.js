// 개미판 규칙: 사람판 규칙을 그대로 쓰고 여왕·꿀·밟기만 더한다
import {Game} from '../src/game.js';import {clamp,wrapA,smooth} from '../src/util.js';
export class AntGame extends Game{
  constructor(M,C,fx,cam,audio){super(M,C,fx,cam,audio);C.game=this;C.fx=fx;C.sfx=(n,m)=>audio.ant?.(n,m)}
  get qn(){const q=this.C.queen;return q&&!q.ko&&this.C.isUp(q)?q:null}
  act(a){const r=super.act(a);if(r&&a=='grab'&&this.target?.k=='queen')this.target=null;return r}
  strike(m,...a){if(m.inv>0&&!m.ko&&m.k=='queen')return;super.strike(m,...a)}
  /* 여왕은 몸이 커서 중심이 멀어도 맞는다 */
  blast(x,z,r,p,d,up){const n=super.blast(x,z,r,p,d,up),q=this.qn;if(q&&!this.hits?.has(q)){const dx=q.x-x,dz=q.z-z,l=Math.hypot(dx,dz);if(l<r+1.5)this.strike(q,dx,.3,dz,p*.8,d*.8,.5)}return n}
  actions(dt){const M=this.M,a=M.act,n=M.aname,t=M.at,q=this.qn;super.actions(dt);
    if(q&&a&&(n=='slashL'||n=='slashR')&&t>a.hit[0]-.02&&t<a.hit[1]+.05&&!this.hits.has(q)){const B=M.J['tp'+(n=='slashL'?'L':'R')],fx=Math.sin(q.yaw),fz=Math.cos(q.yaw);for(const u of[-1.5,-.6,.3,1.1])if(Math.hypot(q.x+fx*u-B.x,q.z+fz*u-B.z)<1.15){this.strike(q,Math.sin(M.yaw),.2,Math.cos(M.yaw),9.2,36,.5);break}}}
}
