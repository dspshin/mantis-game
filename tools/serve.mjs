// 게임 폴더만 이 컴퓨터 안(127.0.0.1)에서 여는 작은 서버. 창을 닫으면 끝난다.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import{fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.bin':'application/octet-stream','.json':'application/json'};
http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';if(!p.startsWith(root+path.sep)){r.writeHead(403);return r.end()}
  fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d)})}).listen(+process.argv[2],'127.0.0.1');
