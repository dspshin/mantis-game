// 시험용 도구(게임은 쓰지 않음): 멈춰 놓고 개미를 가까이 보거나 걸음을 잰다
const g=()=>window.__g;
export const adv=s=>{for(let i=0;i<Math.round(s*60);i++)g().tick(1/60)};
export const ui=on=>{for(const i of['title','hud','over','pause'])document.getElementById(i).style.visibility=on?'':'hidden'};
/* 화면을 w×h 로 고정해 그린다 */
export function shot(px,py,pz,tx,ty,tz,fov=40){const{cam,render,C}=g();cam.position.set(px,py,pz);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(tx,ty,tz);C.upload();render(.016);render(.016)}
export function at(m,dist=3,yaw=.8,h=.5,fov=35){const p=m.p,a=m.yaw+yaw;shot(p.x+Math.sin(a)*dist,p.y+h*dist,p.z+Math.cos(a)*dist,p.x,p.y,p.z,fov)}
/* 종류별로 한 줄로 세운다 */
export function lineup(x0=-4,z0=4){const{C,M}=g();const seen={};let x=x0;for(const k of['worker','soldier','acid','wing','honey','queen']){const m=C.men.find(m=>m.k==k);seen[k]=m;x+=m.s*.45;C.place(m,x,z0,Math.PI*.15);x+=m.s*.45+.25;m.st='stand';m.tmr=1e9;m.sleep=0;m.ko=false}for(const m of C.men)if(seen[m.k]!==m){m.st='nest';m.p.y=-20}return seen}
/* 디딘 발이 미끄러지는 빠르기와 뼈 길이 초과 */
export function feet(sec=8){const{C}=g(),pv=C.men.map(()=>new Float32Array(18)),o={};for(let f=0;f<60*sec;f++){for(const m of C.men)pv[m.i].set(m.F);const sw=C.men.map(m=>m.sw.slice()),st=C.men.map(m=>m.st);g().tick(1/60);for(const m of C.men){if(!['ring','bite','stand','flee','aim','emerge','call','spray'].includes(m.st)||st[m.i]!=m.st)continue;const a=o[m.k]??={n:0,slide:0,far:0,body:0,six:0};let up=0;for(let L=0;L<6;L++){const k=L*3;if(m.sw[L]>=0)up++;if(sw[m.i][L]<0&&m.sw[L]<0){a.n++;const d=Math.hypot(m.F[k]-pv[m.i][k],m.F[k+2]-pv[m.i][k+2])*60;a.slide+=d}const h=m.K.hips[L].clone().multiplyScalar(m.s).applyQuaternion(m.q).add(m.p),l=m.K.len[L];if(Math.hypot(m.F[k]-h.x,m.F[k+1]-h.y,m.F[k+2]-h.z)>(l.x+l.y+l.z)*m.s*.98)a.far++}a.body+=Math.hypot(m.vx,m.vz);if(up>4)a.six++}}
  for(const k in o){const a=o[k];a.slide=+(a.slide/a.n).toFixed(3);a.farPct=+(a.far/a.n*100).toFixed(2);a.body=+(a.body/a.n*6).toFixed(2);a.airPct=+(a.six/a.n*600).toFixed(2);delete a.far;delete a.six}return{o,nan:C.men.some(m=>isNaN(m.p.x+m.q.x)||m.F.some(isNaN))}}
/* 그리지 않고 자동 조종으로 한 판을 빠르게 돌린다 */
export function sim(max=400,each=10){const{G,C}=g();G.start();G.bot=true;const log=[];let hl=0,min=100;const t0=performance.now();let f=0;for(;f<max*60&&G.state=='play';f++){g().tick(1/60);min=Math.min(min,G.hp);if(f%(each*60)==0)log.push([f/60,Math.round(G.hp),C.alive,C.field(),C.wave,C.cnt?.cl,Math.round(C.queen.hp)].join(' '))}return{win:G.win,state:G.state,t:+(f/60).toFixed(1),alive:C.alive,hp:Math.round(G.hp),min:Math.round(min),best:G.best,cpu:+((performance.now()-t0)/f).toFixed(2),log}}
/* 여러 순간을 한 장에 모은다: 걸음과 나뒹굼을 눈으로 본다 */
export async function strip(n,step,view,w=420,h=260){const c=document.createElement('canvas');c.width=w*4;c.height=h*Math.ceil(n/4);const x=c.getContext('2d'),s=document.getElementById('c');for(let i=0;i<n;i++){if(i)adv(step);view(i);x.drawImage(s,0,0,s.width,s.height,(i%4)*w,Math.floor(i/4)*h,w-3,h-3)}let e=document.getElementById('strip');e?.remove();e=c;e.id='strip';e.style.cssText='position:fixed;inset:0;z-index:99;width:100%;height:auto;background:#000';document.body.append(e)}
/* 무대: 다른 개미를 치우고 한 마리만 남겨 행동시킨다 */
export function solo(k,x=0,z=6){const{C,G,M}=g();G.start();G.bot=false;for(const m of C.men){m.st='nest';m.p.y=-20}const m=C.men.find(m=>m.k==k);C.place(m,x,z,Math.PI);m.st='ring';m.cool=0;C.wave=5;C.nq=[];return m}
export const side=(m,d=3.2,h=.35)=>()=>{const p=m.p;shot(p.x+d,p.y+h*d,p.z+d*.25,p.x,p.y,p.z,34)};
/* 자동 조종 전투를 게임 카메라로 띄엄띄엄 찍는다 */
export const fight=async(from,n=12,step=.1)=>{const{G}=g();await strip(n,step,()=>{g().C.upload();g().render(.016);g().render(.016)})};
/* 난이도를 바꿔 가며 여러 판을 돌린다 */
export async function tune(set={},n=6){const{TUNE}=await import('/ants/ants.js');Object.assign(TUNE,set);const o=[];for(let i=0;i<n;i++){const r=sim(300,1e6);o.push((r.win?'W':'L')+r.t+' hp'+r.hp+' min'+r.min+' left'+r.alive)}return o}
/* 실제 화면 갱신으로 재는 빠르기 */
export function fps(sec=50){return new Promise(ok=>{const a=[];let l=performance.now(),s=l;const f=t=>{a.push(t-l);l=t;if(t-s<sec*1000&&g().G.state=='play')requestAnimationFrame(f);else{a.shift();const b=a.slice().sort((x,y)=>x-y);ok({frames:a.length,sec:+((t-s)/1000).toFixed(1),fps:+(a.length/((t-s)/1000)).toFixed(1),p95:+b[b.length*.95|0].toFixed(1),p99:+b[b.length*.99|0].toFixed(1),max:+b.at(-1).toFixed(1),over25:a.filter(x=>x>25).length,alive:g().C.alive,hp:Math.round(g().G.hp),win:g().G.win,size:document.getElementById('c').width+'x'+document.getElementById('c').height})}};requestAnimationFrame(f)})}
