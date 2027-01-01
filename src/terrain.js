import {fbm2,noise2,smooth} from './util.js';
export const ARENA=30;              // 싸움터 반지름(m)
export function height(x,z){
  const r=Math.hypot(x,z);
  let h=fbm2(x*.045+3.1,z*.045-7.7,3)*1.5*smooth(2,22,r)+fbm2(x*.19,z*.19,2)*.24;
  h+=smooth(ARENA+1,ARENA+18,r)*2.1;
  return h}
/* 0=풀, 1=맨흙 (처음 상태) */
export function mudAt(x,z){const r=Math.hypot(x*1.0+2,z*1.15-1);
  const n=fbm2(x*.11+40,z*.11+9,4);return smooth(.1,-.16,(r-13.5)*.045+n*-.9)}
