// 브라우저 콘솔용 측정 도구: import('/tools/bench.js').then(b=>b.bench())
// 화면 갱신 주기와 무관하게, 한 장을 그리고 GPU가 끝날 때까지 걸린 시간(ms)을 잰다.
export const adv=s=>{for(let i=0;i<Math.round(s*60);i++)__g.tick(1/60)};
export const pic=()=>{__g.render(.016);__g.render(.016)};
export function T(n=9){const gl=__g.R.getContext(),px=new Uint8Array(4),f=()=>{__g.render(.016);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)};f();f();const a=[];for(let i=0;i<n;i++){const t=performance.now();f();a.push(performance.now()-t)}a.sort((x,y)=>x-y);return +a[1].toFixed(1)+'/'+a[n>>1].toFixed(1)}
export function bench(){
  const g=__g,o={},ms=[];g.scene.traverse(x=>{if(x.isMesh)ms.push(x)});
  const hide=(l,k)=>{const v=l.map(m=>m.visible);l.forEach(m=>m.visible=false);o[k]=T();l.forEach((m,i)=>m.visible=v[i])};
  o.size=document.getElementById('c').width+'x'+document.getElementById('c').height;o.full=T(15);
  g.R.shadowMap.autoUpdate=false;o.noShadow=T();g.R.shadowMap.autoUpdate=true;
  hide(g.world.grass.map(x=>x.me),'noGrass');hide(g.world.stat,'noVeg');hide(ms.filter(m=>m.geometry.attributes.aI),'noCrowd');hide(g.M.group.children.slice(),'noMantis');
  const P=g.post;if(P){for(const s of[2,0]){P.main.samples=s;P.main.dispose();o['msaa'+s]=T()}P.main.samples=4;P.main.dispose()}
  hide(ms,'onlyPost');o.full2=T(15);let t=performance.now();adv(2);o.cpuTick=+((performance.now()-t)/120).toFixed(2);
  g.R.info.reset();g.render(.016);o.calls=g.R.info.render.calls;o.tris=g.R.info.render.triangles;return o}
// 땅에 닿은 발의 미끄러짐(m/s)과 사람끼리 겹친 비율
export async function feet(sec=12){const{height}=await import('/src/terrain.js'),g=__g,C=g.C,st={},pv=new Map(),ov={n:0,lt35:0};for(let f=0;f<60*sec;f++){g.tick(1/60);for(const m of C.men){const ok=['run','ring','attack','flee','stand','stagger','cheer'].includes(m.st);for(const j of[11,12]){const k=m.i*20+j,x=m.P[j*3],y=m.P[j*3+1],z=m.P[j*3+2],h=y-height(x,z),p=pv.get(k);if(ok&&p&&p.st==m.st&&h<.10&&p.h<.10){const d=Math.hypot(x-p.x,z-p.z)*60,b=Math.hypot(m.x-p.mx,m.z-p.mz)*60,s=st[m.st]??={n:0,slide:0,body:0,bad:0};s.n++;s.slide+=d;s.body+=b;if(d>.6)s.bad++}pv.set(k,{x,z,h,mx:m.x,mz:m.z,st:m.st})}}
  if(f%20==0){const u=C.men.filter(m=>C.isUp(m));for(const a of u){let q=9;for(const b of u)if(a!=b)q=Math.min(q,Math.hypot(a.x-b.x,a.z-b.z));ov.n++;if(q<.35)ov.lt35++}}}
  for(const k in st){const s=st[k];s.slide=+(s.slide/s.n).toFixed(2);s.body=+(s.body/s.n).toFixed(2);s.badPct=+(s.bad/s.n*100).toFixed(1);delete s.bad}return{st,overlapPct:+(ov.lt35/ov.n*100).toFixed(1),nan:C.men.some(m=>m.P.some(isNaN))}}
// 여러 장을 재서 가장 빠름/하위5%/가운데/상위95% (ms)
export function S(n=60){const gl=__g.R.getContext(),px=new Uint8Array(4),a=[];for(let i=0;i<n+3;i++){const t=performance.now();__g.render(.016);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(i>2)a.push(performance.now()-t)}a.sort((x,y)=>x-y);return[a[0],a[n*.05|0],a[n>>1],a[n*.95|0]].map(x=>x.toFixed(1)).join('/')}
export function parts(n=40){const g=__g,ms=[],o={};g.scene.traverse(x=>{if(x.isMesh)ms.push(x)});const V=(k,l)=>{const v=l.map(m=>m.visible);l.forEach(m=>m.visible=false);o[k]=S(n);l.forEach((m,i)=>m.visible=v[i])};o.full=S(n);V('noVeg',g.world.stat);V('noGrassNear',[g.world.grass[0].me]);V('noGrassFar',[g.world.grass[1].me]);V('noCrowd',ms.filter(m=>m.geometry.attributes.aI));V('noMantis',g.M.group.children.slice());g.R.shadowMap.autoUpdate=false;o.noShadow=S(n);g.R.shadowMap.autoUpdate=true;const P=g.post;for(const s of[2,0]){P.main.samples=s;P.main.dispose();o['msaa'+s]=S(n)}P.main.samples=4;P.main.dispose();V('onlyPost',g.scene.children.filter(x=>!x.isLight));o.full2=S(n);g.R.info.reset();g.render(.016);o.tris=g.R.info.render.triangles;return o}
// 전투를 자동으로 진행하며 매 프레임 계산+그리기 시간을 모두 잰다
export function battle(sec=20){const g=__g,gl=g.R.getContext(),px=new Uint8Array(4),a=[];for(let i=0;i<sec*60&&g.G.state=='play';i++){const t=performance.now();g.tick(1/60);g.render(.016);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);a.push(performance.now()-t)}const s=a.slice().sort((x,y)=>x-y),n=s.length;return{n,med:+s[n>>1].toFixed(1),p95:+s[n*.95|0].toFixed(1),p99:+s[n*.99|0].toFixed(1),max:+s[n-1].toFixed(1),over16:+(a.filter(x=>x>16.7).length/n*100).toFixed(1),alive:g.C.alive}}
// 실제 게임처럼 계산과 그리기가 겹치게 이어서 돌려 초당 장수를 잰다 (세 장마다 GPU를 기다림)
export function stream(sec=12){const g=__g,gl=g.R.getContext(),px=new Uint8Array(4),W=[];let n=0,t=performance.now();const t0=t;for(let i=0;i<sec*60&&g.G.state=='play';i++){g.tick(1/60);g.render(.016);n++;if(i%3==2){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const u=performance.now();W.push((u-t)/3);t=u}}W.sort((a,b)=>a-b);const m=(performance.now()-t0)/n;return{fps:+(1000/m).toFixed(1),ms:+m.toFixed(1),p95:+W[W.length*.95|0].toFixed(1),p99:+W[W.length*.99|0].toFixed(1),alive:g.C.alive}}
