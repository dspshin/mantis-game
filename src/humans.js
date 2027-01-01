// 구운 사람 모델 읽기 (tools/make_humans.py)
import * as THREE from 'three';
const base=new URL('../assets/',import.meta.url).href;
export async function loadHumans(R){const tl=new THREE.TextureLoader(),T=async n=>{const t=await tl.loadAsync(base+n);t.anisotropy=4;return t};
  return Promise.all(['a','b','c','d','e'].map(async k=>{const B=n=>fetch(base+n).then(r=>{if(!r.ok)throw Error(n);return r.arrayBuffer()}),[b,l,n,m,o]=await Promise.all([B(`man_${k}.bin`),B(`man_${k}_l.bin`),T(`man_${k}_n.png`),T(`man_${k}_m.png`),T(`man_${k}_o.png`)]);
    const read=b=>{const[nv,ni]=new Uint32Array(b,0,2);let p=8;const g=new THREE.BufferGeometry(),F=(name,c)=>{g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(b,p,nv*c),c));p+=nv*c*4};F('position',3);F('normal',3);F('tangent',4);F('uv',2);F('aSI',4);F('aSW',4);g.setIndex(new THREE.BufferAttribute(new Uint16Array(b,p,ni),1));return g};return{geo:read(b),low:read(l),maps:{normal:n,mask:m,ao:o}}}))}
