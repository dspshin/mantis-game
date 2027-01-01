// 흙먼지, 흙덩이, 풀잎 조각
import * as THREE from 'three';import {clamp,lerp,smooth,rng,GLSL_NOISE} from './util.js';import {height,mudAt} from './terrain.js';
const MAX=420,MD=520;
export class FX{
  constructor(scene,sun){this.R=rng(9);this.p=[];this.d=[];this.hd=0;
    const q=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);
    this.a=new THREE.InstancedBufferAttribute(new Float32Array(MAX*4),4);this.b=new THREE.InstancedBufferAttribute(new Float32Array(MAX*4),4);this.c=new THREE.InstancedBufferAttribute(new Float32Array(MAX*3),3);for(const[n,x]of[['iA',this.a],['iB',this.b],['iC',this.c]]){x.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,x)}g.instanceCount=0;this.g=g;
    this.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uSun:{value:sun.clone().normalize()},uD:{value:null},uRes:{value:new THREE.Vector2(1,1)},uNF:{value:new THREE.Vector2(.1,200)}},
      vertexShader:`attribute vec4 iA,iB;attribute vec3 iC;varying vec2 vU;varying vec4 vB;varying vec3 vC;varying float vZ;varying vec3 vR,vUp;void main(){vU=uv;vB=iB;vC=iC;vec4 mv=viewMatrix*vec4(iA.xyz,1.);float a=iB.y*6.28+iB.x*.6*(iB.y-.5);vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;mv.xy+=p*iA.w;vZ=-mv.z;gl_Position=projectionMatrix*mv;vR=vec3(cos(a),sin(a),0.);vUp=vec3(-sin(a),cos(a),0.);}`,
      fragmentShader:`varying vec2 vU;varying vec4 vB;varying vec3 vC;varying float vZ;varying vec3 vR,vUp;uniform vec3 uSun;uniform sampler2D uD;uniform vec2 uRes,uNF;${GLSL_NOISE}
      void main(){vec2 p=vU*2.-1.;float r=length(p);if(r>1.)discard;float n=vn2(vU*3.5+vB.y*40.+vB.x*.5)*.55+vn2(vU*9.+vB.y*13.-vB.x*.4)*.3+vn2(vU*21.+vB.y*7.)*.15;
       float a=smoothstep(1.,.15,r+(n-.5)*1.3)*smoothstep(.30,.72,n+.28*(1.-r));a*=vB.z;
       #ifdef SOFT
       float z=texture2D(uD,gl_FragCoord.xy/uRes).x*2.-1.;float lz=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));if(lz<vZ-.02)discard;a*=clamp((lz-vZ)*1.4,0.,1.);
       #endif
       a*=smoothstep(.6,2.5,vZ);
       vec3 nn=normalize(vec3(p.x+(n-.5),p.y+(vn2(vU*6.+3.)-.5),sqrt(max(0.,1.-r*r))+.2));vec3 N=vR*nn.x+vUp*nn.y+vec3(0,0,nn.z);vec3 L=(viewMatrix*vec4(uSun,0.)).xyz;
       float l=.42+.75*max(0.,dot(N,L)*.5+.5)+.9*pow(max(0.,-L.z),3.)*(1.-a);gl_FragColor=vec4(vC*l*(.75+.5*n),a);}`});
    this.mesh=new THREE.Mesh(g,this.mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=5;this.scene=scene;
    const cg=new THREE.IcosahedronGeometry(1,0);{const a=cg.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=.8+.35*Math.sin(x*7+y*5+z*9);a.setXYZ(i,x*k,y*k*.8,z*k)}cg.computeVertexNormals()}
    this.deb=new THREE.InstancedMesh(cg,new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),MD);this.deb.castShadow=true;this.deb.receiveShadow=true;this.deb.frustumCulled=false;const C=new THREE.Color(),m0=new THREE.Matrix4().makeScale(0,0,0);for(let i=0;i<MD;i++){this.deb.setMatrixAt(i,m0);this.deb.setColorAt(i,C.setRGB(.1,.065,.035));this.d.push({l:0})}scene.add(this.deb)}
  puff(x,y,z,o={}){if(this.p.length>=MAX)this.p.shift();const R=this.R;this.p.push({x,y,z,vx:o.vx||0,vy:o.vy||0,vz:o.vz||0,s:o.s||1,g:o.g||1.4,t:0,l:o.l||1.4,a:o.a||.5,r:R(),c:o.c||this.dust(x,z)})}
  dust(x,z){const m=mudAt(x,z),v=.85+this.R()*.3;return[lerp(.27,.34,m)*v,lerp(.21,.225,m)*v,lerp(.12,.13,m)*v]}
  chunk(x,y,z,vx,vy,vz,s,leaf){const d=this.d[this.hd],R=this.R;d.x=x;d.y=y;d.z=z;d.vx=vx;d.vy=vy;d.vz=vz;d.s=s;d.l=5+R()*5;d.rx=R()*6;d.ry=R()*6;d.wx=(R()-.5)*22;d.wy=(R()-.5)*22;d.leaf=leaf;d.rest=false;const k=.7+R()*.6;this.deb.setColorAt(this.hd,_C.setRGB(leaf?.07*k:.115*k,leaf?.14*k:.07*k,leaf?.02:.038*k));this.deb.instanceColor.needsUpdate=true;this.hd=(this.hd+1)%MD}
  burst(x,z,pow=1,dx=0,dz=0){const R=this.R,y=height(x,z),n=Math.round(7*pow);for(let i=0;i<n;i++){const a=R()*6.28,v=(1+R()*2.4)*pow;this.puff(x+Math.cos(a)*.35*pow,y+.15+R()*.3,z+Math.sin(a)*.35*pow,{vx:Math.cos(a)*v+dx*2,vy:.6+R()*1.7*pow,vz:Math.sin(a)*v+dz*2,s:.55+R()*.8*pow,g:1.7+R(),l:1+R()*1.4,a:.34+.20*R()})}
    for(let i=0;i<12*pow;i++){const a=R()*6.28,v=1.5+R()*4*pow;this.chunk(x,y+.1,z,Math.cos(a)*v+dx*3,2.2+R()*4.4*pow,Math.sin(a)*v+dz*3,.02+R()*R()*.075,R()<.32)}}
  ring(x,z,rad){const R=this.R;for(let i=0;i<34;i++){const a=i/34*6.28+R()*.2,v=rad*(1.5+R()*.8);this.puff(x+Math.cos(a)*.9,height(x,z)+.2,z+Math.sin(a)*.9,{vx:Math.cos(a)*v,vy:.5+R()*.8,vz:Math.sin(a)*v,s:.8+R()*.7,g:2.2+R(),l:1.2+R()*.9,a:.36})}}
  step(p,v){const R=this.R;for(let i=0;i<(v>5?4:2);i++)this.puff(p.x+(R()-.5)*.4,p.y+.06,p.z+(R()-.5)*.4,{vx:(R()-.5)*1.2,vy:.25+R()*.5,vz:(R()-.5)*1.2,s:.3+R()*.35,g:1.1,l:.7+R()*.6,a:.13+.035*Math.min(6,v)});if(v>4)for(let i=0;i<4;i++)this.chunk(p.x,p.y+.05,p.z,(R()-.5)*3,1.5+R()*2.4,(R()-.5)*3,.015+R()*.035,R()<.5)}
  update(dt,cam){const P=this.p;for(let i=P.length-1;i>=0;i--){const q=P[i];q.t+=dt;if(q.t>q.l){P.splice(i,1);continue}const k=Math.exp(-2.6*dt);q.vx*=k;q.vz*=k;q.vy=q.vy*k-.12*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.d=(q.x-cam.x)**2+(q.y-cam.y)**2+(q.z-cam.z)**2}
    P.sort((a,b)=>b.d-a.d);let n=0;const A=this.a.array,B=this.b.array,C=this.c.array;for(const q of P){const u=q.t/q.l,i=n*4;A[i]=q.x;A[i+1]=q.y;A[i+2]=q.z;A[i+3]=q.s*(1+q.g*(1-Math.exp(-3*u)));B[i]=q.t;B[i+1]=q.r;B[i+2]=q.a*smooth(0,.07,u)*(1-u)**1.35;C[n*3]=q.c[0];C[n*3+1]=q.c[1];C[n*3+2]=q.c[2];n++}this.g.instanceCount=n;this.a.needsUpdate=this.b.needsUpdate=this.c.needsUpdate=true;
    let ch=false;for(let i=0;i<MD;i++){const d=this.d[i];if(d.l<=0)continue;d.l-=dt;ch=true;if(!d.rest){d.vy-=(d.leaf?5:13)*dt;const k=d.leaf?Math.exp(-1.8*dt):1;d.vx*=k;d.vz*=k;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;d.rx+=d.wx*dt;d.ry+=d.wy*dt;const y=height(d.x,d.z)+d.s*.5;if(d.y<y){d.y=y;if(d.vy<-2){d.vy*=-.28;d.vx*=.5;d.vz*=.5;d.wx*=.5}else d.rest=true}}
      const s=d.s*smooth(0,.6,d.l);_E.set(d.rx,d.ry,0);_Q.setFromEuler(_E);_M.compose(_P.set(d.x,d.y,d.z),_Q,d.leaf?_S.set(s*1.2,s*.12,s*.7):_S.set(s,s,s));this.deb.setMatrixAt(i,_M)}if(ch)this.deb.instanceMatrix.needsUpdate=true}
}
const _C=new THREE.Color(),_M=new THREE.Matrix4(),_Q=new THREE.Quaternion(),_E=new THREE.Euler(),_P=new THREE.Vector3(),_S=new THREE.Vector3();
