// 인터넷 공개용 묶음을 web/ 에 만든다. 게임에 필요한 파일만 넣는다(제작 도구, 메모 제외). Vercel도 배포할 때 이 파일을 실행한다.
import fs from 'node:fs';import path from 'node:path';import{fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'web'),R=p=>fs.readFileSync(path.join(root,p),'utf8');
const names=['index.html','style.css','src','vendor','assets'];
if(fs.existsSync(out)){const extra=fs.readdirSync(out).filter(n=>!names.includes(n)&&n!='.DS_Store');if(extra.length)throw Error('web/ 에 모르는 파일이 있어 멈춥니다: '+extra);for(const n of names)fs.rmSync(path.join(out,n),{recursive:true,force:true})}
fs.mkdirSync(out,{recursive:true});
for(const d of['src','vendor','assets'])fs.cpSync(path.join(root,d),path.join(out,d),{recursive:true,filter:p=>!path.basename(p).startsWith('.')});
const sub=(s,a,b)=>{if(s.split(a).length!=2)throw Error('바꿀 곳을 못 찾음: '+a);return s.replace(a,()=>b)};
let h=R('index.html');
h=sub(h,'게임 창을 닫고 다시 실행해 주세요.','잠시 뒤 새로고침해 주세요.');
h=sub(h,'</title>',`</title>
<meta name="description" content="사마귀 한 마리, 사람 백 명. 브라우저에서 바로 하는 3D 액션 게임."><meta property="og:title" content="풀숲의 왕 — 사마귀 대 백 명"><meta property="og:description" content="브라우저에서 바로 하는 3D 액션 게임.">`);
h=sub(h,'<small id="load">','<p id="pc">키보드와 마우스가 있는 컴퓨터에서 할 수 있습니다.</p><small id="load">');
fs.writeFileSync(path.join(out,'index.html'),h);
fs.writeFileSync(path.join(out,'style.css'),R('style.css')+'\n#pc{display:none}@media (hover:none) and (pointer:coarse){#pc{display:block;color:#ffd27a;font-weight:700}}\n');
console.log('web/ 완성');
