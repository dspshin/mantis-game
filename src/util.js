import * as THREE from 'three';
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export const damp=(a,b,l,dt)=>b+(a-b)*Math.exp(-l*dt);
export const TAU=Math.PI*2, DEG=Math.PI/180;
export const wrapA=a=>{a=(a+Math.PI)%TAU;if(a<0)a+=TAU;return a-Math.PI};
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export class Spring{constructor(x=0,f=4,z=.6){this.x=x;this.v=0;this.f=f;this.z=z}
  step(target,dt){const w=this.f*TAU;let n=Math.max(1,Math.ceil(dt*w/0.4));const h=dt/n;for(let i=0;i<n;i++){this.v+=(w*w*(target-this.x)-2*this.z*w*this.v)*h;this.x+=this.v*h}return this.x}}
const P=new Uint8Array(512);{const r=rng(77);const p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=Math.floor(r()*(i+1));[p[i],p[j]]=[p[j],p[i]]}for(let i=0;i<512;i++)P[i]=p[i&255]}
const f5=t=>t*t*t*(t*(t*6-15)+10);
const g2=(h,x,y)=>{const a=h/256*TAU;return Math.cos(a)*x+Math.sin(a)*y};
export function noise2(x,y){const X=Math.floor(x),Y=Math.floor(y);x-=X;y-=Y;const a=X&255,b=Y&255,u=f5(x),v=f5(y);
  const A=P[a]+b,B=P[a+1]+b;return lerp(lerp(g2(P[A],x,y),g2(P[B],x-1,y),u),lerp(g2(P[A+1],x,y-1),g2(P[B+1],x-1,y-1),u),v)*1.5}
export function fbm2(x,y,o=4){let s=0,a=.5;for(let i=0;i<o;i++){s+=a*noise2(x,y);x=x*2.03+17.1;y=y*2.03+5.3;a*=.5}return s}
/* 두 뼈 역운동학. out 에 중간 관절을 쓰고 끝점을 길이 안으로 당긴다 */
const _d=new THREE.Vector3(),_p=new THREE.Vector3();
export function ik2(root,end,l1,l2,pole,out){
  _d.subVectors(end,root);let L=_d.length();const mx=(l1+l2)*.999,mn=Math.abs(l1-l2)*1.02+1e-4;
  if(L>mx){end.copy(root).addScaledVector(_d,mx/L);L=mx}else if(L<mn){if(L<1e-5){_d.set(0,-1,0);L=1}end.copy(root).addScaledVector(_d,mn/L);L=mn}
  _d.subVectors(end,root).divideScalar(L);
  const a=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-a*a));
  _p.copy(pole).addScaledVector(_d,-pole.dot(_d));if(_p.lengthSq()<1e-8)_p.set(0,1,0);_p.normalize();
  return out.copy(root).addScaledVector(_d,a).addScaledVector(_p,h)}
export const GLSL_NOISE=`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
