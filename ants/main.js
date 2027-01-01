import * as THREE from 'three';import {Mantis} from '../src/mantis.js';import {Ants,N} from './ants.js';import {FX} from '../src/fx.js';import {AntGame} from './game.js';import {clamp,damp} from '../src/util.js';
const $=i=>document.getElementById(i),cv=$('c');
const KEYS=[['W A S D','걷기'],['마우스','둘러보기 (방향키도 가능)'],['왼쪽 클릭','베어 치기 — 세 번째는 내려찍기'],['오른쪽 클릭','낚아채기 → 한 번 더 누르면 던지기'],['잡은 채 왼쪽 클릭','땅에 메치기'],['Shift','질주해 들이받기'],['Space','도약'],['Q','날개 펼쳐 위협 (기세 사용)'],['Esc · M','멈춤 · 소리 끄기']];
for(const k of['keys','keys2'])$(k).innerHTML=KEYS.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('');
const R=new THREE.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.info.autoReset=false;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(50,1,.15,260);
const opt=new URLSearchParams(location.search);
let world=null,post=null,audio={play(){},start(){}},W=1,H=1;
const M=new Mantis(),C=new Ants(),FR=new THREE.Frustum(),FM=new THREE.Matrix4();
async function boot(){
  const wm=await import('./world.js');world=await wm.createWorld(R,scene,cam);
  scene.add(M.group);C.attach(scene);
  const am=await import('./audio.js').catch(()=>null);if(am)audio=new am.AntAudio();
  const fx=new FX(scene,world.sun),G=new AntGame(M,C,fx,cam,audio);window.__g={G,M,C,fx,world,R,scene,cam,THREE,render,tick,get post(){return post}};
  const pm=await import('../src/post.js');if(pm)post=new pm.Post(R,scene,cam,fx,world);else scene.add(fx.mesh);
  G.onSlam=(x,z,r)=>world.stamp?.(x,z,r,1);G.onStep=(p,v)=>world.stamp?.(p.x,p.z,.42,.35);G.onBody=(m,v)=>world.stamp?.(m.x,m.z,.8,.22);G.onKO=n=>{if(n>1){$('chain').textContent=n+'마리 연속';$('chain').style.opacity=1;clearTimeout(G.ct);G.ct=setTimeout(()=>$('chain').style.opacity=0,1300)}};
  const say=(a,b,t=3800)=>{const e=$('ban');e.querySelector('b').textContent=a;e.querySelector('span').textContent=b;e.classList.add('on');clearTimeout(G.bt2);G.bt2=setTimeout(()=>e.classList.remove('on'),t)};G.say=say;
  const WV=[0,['병정개미','큰턱이 벌어지면 곧 뭅니다. 세 번째 내려찍기가 잘 듣습니다.'],['불개미','멀리서 개미산을 쏩니다. 달려가서 먼저 치세요.'],['날개미','머리 위를 돌다 내리꽂습니다. 다가올 때 베세요.'],['개미굴 총공격','모든 개미가 몰려옵니다.'],['여왕개미','여왕을 쓰러뜨리면 이깁니다. 잡은 개미를 던져 보세요.']];
  C.onWave=k=>{say(...WV[k]);audio.ant?.('horn')};C.onHoney=m=>{G.hp=Math.min(100,G.hp+14);audio.ant?.('honey');$('chain').textContent='꿀! 체력 회복';$('chain').style.opacity=1;clearTimeout(G.ct);G.ct=setTimeout(()=>$('chain').style.opacity=0,1300)};
  C.onQueen=()=>{const q=C.queen;if(q.ko&&G.state=='play'){G.shake(.9);fx.burst(q.x,q.z,2);setTimeout(()=>{if(G.state=='play')G.finish(true)},500)}};
  G.onEnd=w=>setTimeout(()=>{if(G.state!='over')return;clearInterval(G.tt);$('tip').style.opacity=0;document.exitPointerLock?.();$('over').classList.remove('off');$('ot').textContent=w?'여왕이 쓰러졌다':'개미 떼의 승리';$('os').textContent=w?`${fmt(G.time)} 만에 개미굴을 물리쳤습니다. 쓰러뜨린 개미 ${N-C.alive}마리, 최다 연속 ${G.best}마리.`:`${N-C.alive}마리를 쓰러뜨리고 지쳤습니다. 기어오른 개미는 Q로 털어 내세요.`},w?3200:2200);
  scene.traverse(o=>{if(o.isMesh&&!o.renderOrder&&!world.stat?.includes(o)&&(o.parent==M.group||o.geometry.attributes.aI))o.renderOrder=-2});size();input(G);hud(G);world.warm?.(R,scene,cam);$('load').textContent='소리를 켜면 더 재미있습니다.';$('go').disabled=false;last=performance.now();requestAnimationFrame(loop);if(opt.has('bot')){G.bot=true;begin()}}
const fmt=t=>`${Math.floor(t/60)}분 ${Math.floor(t%60)}초`;
let last=0,paused=false,ft=16,sc=1,acc=0,cnt=0,slow=0,fast=0,ms4=true,since=99,wait=8;const maxDpr=Math.min(devicePixelRatio,+(opt.get('dpr')||1.25));
function size(){W=innerWidth;H=innerHeight;R.setPixelRatio(1);const w=Math.max(2,Math.round(W*maxDpr*sc)),h=Math.max(2,Math.round(H*maxDpr*sc));R.setSize(w,h,false);cam.aspect=W/H;cam.updateProjectionMatrix();post?.resize(w,h)}
addEventListener('resize',size);
function tick(dt){const{G}=window.__g;G.update(dt);C.upload();world.update(dt,G.time,M,cam)}
function render(dt=.016){cam.updateMatrixWorld();FR.setFromProjectionMatrix(FM.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));C.cull(FR,cam.position);world?.cull?.(FR,cam);R.info.reset();post?post.render(dt):R.render(scene,cam)}
/* 느리면 가장자리 다듬기→해상도 순서로 낮추고, 여유가 생기면 되돌린다. 올리자마자 다시 느려지면 다음엔 더 오래 기다린다 */
const msaa=n=>{if(post){post.main.samples=n;post.main.dispose()}ms4=n==4};
function adapt(f){since++;if(f<50){fast=0;if(++slow>3&&(ms4||sc>.62)){slow=0;if(since<16)wait=Math.min(120,wait*2);if(ms4)msaa(2);else{sc=Math.max(.6,sc-.08);size()}}}
  else{slow=Math.max(0,slow-1);if(f>57&&(sc<1||!ms4)&&++fast>wait){fast=0;since=0;if(sc<1){sc=sc>.91?1:sc+.08;size()}else msaa(4)}}}
function loop(t){requestAnimationFrame(loop);const raw=t-last;last=t;if(window.__hold)return;const dt=clamp(raw/1000,.001,.05);if(!paused)tick(dt);render(dt);
  ft=damp(ft,raw,3,raw/1000);acc+=raw;cnt++;if(acc>500){const f=cnt*1000/acc;window.__fps=f;if($('fps').dataset.on)$('fps').textContent=f.toFixed(0)+' FPS · '+cv.width+'×'+cv.height;if(!opt.has('fix')&&!document.hidden&&f>6)adapt(f);acc=0;cnt=0}}
function begin(){const{G}=window.__g;$('title').classList.add('off');$('over').classList.add('off');$('pause').classList.add('off');$('hud').classList.remove('off');paused=false;world.clear?.();$('ban').classList.remove('on');G.start();try{cv.requestPointerLock?.()?.catch?.(()=>{})}catch{}tips(G)}
function tips(G){const L=['왼쪽 클릭으로 베어 치기, 오른쪽 클릭으로 낚아채기','기세가 차면 Q — 날개를 펼쳐 기어오른 개미를 털어 냅니다','배가 금빛인 꿀단지개미를 잡으면 체력이 돌아옵니다','Shift로 질주, Space로 도약해 포위를 빠져나오세요'];let i=0;const e=$('tip');clearInterval(G.tt);e.textContent=L[0];e.style.opacity=1;G.tt=setInterval(()=>{if(++i>=L.length){e.style.opacity=0;clearInterval(G.tt)}else e.textContent=L[i]},6500)}
function pause(p){const{G}=window.__g;if(G.state!='play'||paused==p)return;paused=p;$('pause').classList.toggle('off',!p);audio.pause?.(p);if(p)document.exitPointerLock?.();else try{cv.requestPointerLock?.()?.catch?.(()=>{})}catch{}}
function input(G){const K={},I=G.inp;const mv=()=>{I.x=(K.KeyD?1:0)-(K.KeyA?1:0);I.z=(K.KeyW?1:0)-(K.KeyS?1:0);I.run=!!(K.ShiftLeft||K.ShiftRight)};
  addEventListener('keydown',e=>{if(e.code=='Space'||e.code.startsWith('Arrow'))e.preventDefault();if(e.repeat)return;K[e.code]=1;mv();if(e.code=='Space')G.press('leap');if(e.code=='KeyQ')G.press('threat');if(e.code=='KeyJ')G.press('light');if(e.code=='KeyK')G.press('grab');if(e.code=='Escape'||e.code=='KeyP')pause(!paused);if(e.code=='KeyM')audio.mute?.();if(e.code=='KeyF'){const f=$('fps');f.dataset.on=f.dataset.on?'':'1';f.textContent=''}if(e.code=='KeyR'&&G.state=='over')begin()});
  addEventListener('keyup',e=>{K[e.code]=0;mv()});addEventListener('blur',()=>{for(const k in K)K[k]=0;mv()});
  cv.addEventListener('mousedown',e=>{if(paused||G.state!='play')return;if(!document.pointerLockElement)try{cv.requestPointerLock?.()?.catch?.(()=>{})}catch{}G.press(e.button==2||e.ctrlKey?'grab':'light')});addEventListener('contextmenu',e=>e.preventDefault());
  let px=null,py=0;addEventListener('mousemove',e=>{if(paused||G.state!='play')return;let dx=e.movementX,dy=e.movementY;if(!document.pointerLockElement){dx=px===null?0:e.clientX-px;dy=e.clientY-py}px=e.clientX;py=e.clientY;G.cy-=clamp(dx,-120,120)*.0032;G.cp=clamp(G.cp+clamp(dy,-120,120)*.0024,-.06,1.05)});
  let was=false;document.addEventListener('pointerlockchange',()=>{const l=!!document.pointerLockElement;if(was&&!l&&G.state=='play')pause(true);was=l});
  addEventListener('wheel',e=>{G.cd=clamp(G.cd+e.deltaY*.006,6.5,15)},{passive:true});G.keys=dt=>{G.cy+=((K.ArrowLeft?1:0)-(K.ArrowRight?1:0))*2.2*dt;G.cp=clamp(G.cp+((K.ArrowUp?1:0)-(K.ArrowDown?1:0))*1.1*dt,-.06,1.05)};
  $('go').onclick=$('re').onclick=$('re2').onclick=begin;$('res').onclick=()=>pause(false)}
function hud(G){const q=s=>document.querySelector(s),hv=q('.hp .v'),hl=q('.hp .lag'),rv=q('.rage .v'),sv=q('.sta .v'),n=$('n'),hu=$('hurt'),hp=q('.hp');let lag=1,pn=-1;let l=performance.now();face($('face'));
  const up=()=>{requestAnimationFrame(up);const t=performance.now(),dt=Math.min(.05,(t-l)/1000);l=t;if(!paused)G.keys(dt);const h=clamp(G.hp/100);lag=lag>h?Math.max(h,lag-dt*.18):h;hv.style.transform=`scaleX(${h})`;hl.style.transform=`scaleX(${lag})`;hp.classList.toggle('low',h<.28);rv.style.transform=`scaleX(${G.rage/100})`;sv.style.transform=`scaleX(${clamp(G.sta)})`;if(C.alive!=pn){n.textContent=pn=C.alive}const q=C.queen,on=q.st!='nest'&&!q.ko;$('boss').classList.toggle('on',on);if(on)$('bv').style.transform=`scaleX(${clamp(q.hp/q.K.hp)})`;G.dmgF*=Math.exp(-5*dt);hu.style.opacity=clamp(G.dmgF*.28+(h<.25&&G.state=='play'?.25:0))};up()}
function face(c){const g=c.getContext('2d');g.translate(66,68);const el=(x,y,a,b,r,f)=>{g.fillStyle=f;g.beginPath();g.ellipse(x,y,a,b,r,0,7);g.fill()};g.strokeStyle='#a9bd5c';g.lineWidth=3;for(const s of[1,-1]){g.beginPath();g.moveTo(s*7,-20);g.quadraticCurveTo(s*18,-52,s*46,-56);g.stroke()}let gr=g.createLinearGradient(0,-26,0,46);gr.addColorStop(0,'#7ea43a');gr.addColorStop(1,'#b6c76c');g.fillStyle=gr;g.beginPath();g.moveTo(-34,-14);g.quadraticCurveTo(0,-36,34,-14);g.quadraticCurveTo(24,20,8,44);g.quadraticCurveTo(0,50,-8,44);g.quadraticCurveTo(-24,20,-34,-14);g.fill();el(0,14,11,6,0,'#9cb856');el(0,26,8,7,0,'#8fae4a');for(const s of[1,-1]){const e=g.createRadialGradient(s*33,-16,2,s*36,-10,24);e.addColorStop(0,'#dfe6a0');e.addColorStop(1,'#7b8f35');el(s*35,-10,17,22,s*.25,e);el(s*33,-7,4,7,0,'#14140a');el(s*30,-17,3,4,0,'#fff')}}
size();boot().then(()=>{try{sessionStorage.removeItem('retry')}catch{}}).catch(e=>{console.error(e);const m=String(e?.message||e?.type||e);if(/fetch|error|man_|import/i.test(m)&&!/WebGL/i.test(m))retryLoad(e);else $('load').textContent='시작하지 못했습니다: '+m});
