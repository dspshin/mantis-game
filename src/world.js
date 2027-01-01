// 정글 공터: 땅, 풀, 식생, 하늘, 빛
import * as THREE from 'three';import {mergeGeometries} from 'three/addons/BufferGeometryUtils.js';
import {height,mudAt,ARENA} from './terrain.js';import {rng,lerp,clamp,smooth,fbm2,noise2,TAU,GLSL_NOISE} from './util.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const SUN=V(-.50,.80,.44).normalize();
const TS=120,TN=300,MS=76,MN=384;
const TRANS=(k)=>`
#if NUM_DIR_LIGHTS > 0
{vec3 sL=directLight.direction;float bk=saturate(dot(-normal,sL)*.75+.25);float vs=pow(saturate(dot(normalize(-vViewPosition),sL)*.5+.5),4.);
 reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.25,1.15,.45)*directLight.color*bk*(.10+.55*vs)*${k.toFixed(2)};}
#endif
`;
const WIND=`uniform float uT;vec3 windAt(vec3 w,float b){float g=sin(uT*.7+w.x*.13+w.z*.11)*.5+.5;return vec3(sin(uT*1.9+w.x*.8+w.z*.5)*(.35+.65*g),sin(uT*2.7+w.x*1.3)*.25,cos(uT*1.6+w.z*.9+w.x*.3)*(.35+.65*g))*b;}`;
const CS=new THREE.Sphere();
export async function createWorld(R,scene,cam){
  const tl=new THREE.TextureLoader(),base=new URL('../assets/',import.meta.url).href,an=Math.min(8,R.capabilities.getMaxAnisotropy());
  const T=async(n,srgb,rep=true)=>{const t=await tl.loadAsync(base+n);if(srgb)t.colorSpace=THREE.SRGBColorSpace;if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=an;t.flipY=false;t.needsUpdate=true;return t};
  const[ma,mn,mm,ta,tn,tm,ba,bn,la,ln,lm]=await Promise.all([T('mud_a.jpg',1),T('mud_n.png'),T('mud_m.png'),T('turf_a.jpg',1),T('turf_n.png'),T('turf_m.png'),T('bark_a.jpg',1),T('bark_n.png'),T('leaf_a.jpg',1,0),T('leaf_n.png',0,0),T('leaf_m.png',0,0)]);
  const U={uT:{value:0}},r=rng(42);
  /* 진흙 지도: R=진흙, G=밟힘 */
  const md=new Uint8Array(MN*MN*4),mud0=new Uint8Array(MN*MN);for(let j=0;j<MN;j++)for(let i=0;i<MN;i++){const x=(i+.5)/MN*MS-MS/2,z=(j+.5)/MN*MS-MS/2;mud0[j*MN+i]=255*mudAt(x,z)}
  const mt=new THREE.DataTexture(md,MN,MN);mt.magFilter=mt.minFilter=THREE.LinearFilter;const clear=()=>{for(let i=0;i<MN*MN;i++){md[i*4]=mud0[i];md[i*4+1]=0;md[i*4+3]=255}mt.needsUpdate=true};clear();let dirty=false;
  const stamp=(x,z,rad,k)=>{const c=MN/MS,cx=(x+MS/2)*c,cz=(z+MS/2)*c,q=rad*c*1.25;for(let j=Math.max(0,Math.floor(cz-q));j<=Math.min(MN-1,cz+q);j++)for(let i=Math.max(0,Math.floor(cx-q));i<=Math.min(MN-1,cx+q);i++){const d=Math.hypot(i-cx,j-cz)/(rad*c),n=noise2(i*.35,j*.35)*.35,f=smooth(1.15,.35,d+n)*k*255,o=(j*MN+i)*4;md[o]=Math.min(255,md[o]+f*.55);md[o+1]=Math.min(255,md[o+1]+f)}dirty=true};
  /* 땅 */
  const hd=new Uint16Array(TN*TN),gp=new Float32Array(TN*TN*3),gi=[];for(let j=0;j<TN;j++)for(let i=0;i<TN;i++){const x=(i/(TN-1)-.5)*TS,z=(j/(TN-1)-.5)*TS,h=height(x,z),o=j*TN+i;hd[o]=THREE.DataUtils.toHalfFloat(h);gp[o*3]=x;gp[o*3+1]=h;gp[o*3+2]=z;if(i&&j)gi.push(o-TN-1,o-1,o-TN,o-TN,o-1,o)}
  const ht=new THREE.DataTexture(hd,TN,TN,THREE.RedFormat,THREE.HalfFloatType);ht.magFilter=ht.minFilter=THREE.LinearFilter;ht.needsUpdate=true;
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.BufferAttribute(gp,3));gg.setIndex(gi);gg.computeVertexNormals();
  const GU={uMud:{value:mt},ma:{value:ma},mn:{value:mn},mm:{value:mm},ta:{value:ta},tn:{value:tn},tm:{value:tm}};
  /* 미리 구운 잡음: 큰 무늬(R 섞임, G 명암, B 색, A 젖음)와 되풀이되는 잔무늬 */
  const QN=512,qd=new Uint8Array(QN*QN*4);for(let j=0;j<QN;j++)for(let i=0;i<QN;i++){const x=((i+.5)/QN-.5)*TS,z=((j+.5)/QN-.5)*TS,o=(j*QN+i)*4;qd[o]=255*(noise2(x*.31,z*.31)*.6+noise2(x*.83+9,z*.83+9)*.4);qd[o+1]=255*(noise2(x*.09+3,z*.09+3)*.6+noise2(x*.27,z*.27)*.4);qd[o+2]=255*noise2(x*.17+20,z*.17+20);qd[o+3]=255*noise2(x*.21+50,z*.21+50)}
  const qt=new THREE.DataTexture(qd,QN,QN);qt.magFilter=qt.minFilter=THREE.LinearFilter;qt.needsUpdate=true;
  const EN=512,eg=new Uint8Array(EN*EN*4),lat=(n,sd)=>{const q=rng(sd),L=Float32Array.from({length:n*n},()=>q());return(u,v)=>{const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,A=a*a*(3-2*a),B=b*b*(3-2*b),g=(p,q)=>L[(q%n)*n+p%n];return lerp(lerp(g(i,j),g(i+1,j),A),lerp(g(i,j+1),g(i+1,j+1),A),B)}},e1=lat(46,3),e2=lat(122,4);for(let j=0;j<EN;j++)for(let i=0;i<EN;i++){const u=i/EN,v=j/EN,o=(j*EN+i)*4;eg[o]=255*(e1(u,v)*.55+e2(u,v)*.3);eg[o+3]=255}
  const et=new THREE.DataTexture(eg,EN,EN);et.wrapS=et.wrapT=THREE.RepeatWrapping;et.magFilter=THREE.LinearFilter;et.minFilter=THREE.LinearMipmapLinearFilter;et.generateMipmaps=true;et.needsUpdate=true;Object.assign(GU,{uQ:{value:qt},uE:{value:et}});
  const gm=new THREE.MeshStandardMaterial({roughness:1});gm.onBeforeCompile=s=>{Object.assign(s.uniforms,GU);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
     varying vec3 vW;uniform sampler2D uMud,ma,mn,mm,ta,tn,tm,uQ,uE;
     vec3 gN;float gR,gA;
     // 두 방향으로 겹쳐 반복 무늬를 숨긴다. 한쪽만 보이는 곳은 한 번만 읽는다
     void two(sampler2D A,sampler2D N,sampler2D M,vec2 u1,vec2 u2,vec2 x1,vec2 y1,vec2 x2,vec2 y2,float bl,out vec3 c,out vec3 n,out vec3 h){c=n=h=vec3(0.);
       if(bl<.999){float w=1.-bl;c+=textureGrad(A,u1,x1,y1).rgb*w;n+=(textureGrad(N,u1,x1,y1).xyz*2.-1.)*w;h+=textureGrad(M,u1,x1,y1).rgb*w;}
       if(bl>.001){c+=textureGrad(A,u2,x2,y2).rgb*bl;vec3 a=textureGrad(N,u2,x2,y2).xyz*2.-1.;a.xy=vec2(a.x*.76-a.y*.65,a.x*.65+a.y*.76);n+=a*bl;h+=textureGrad(M,u2,x2,y2).rgb*bl;}}`).replace('#include <color_fragment>',`
     vec2 P=vW.xz;vec4 mp=texture2D(uMud,P/${MS}.+.5);vec4 qn=texture2D(uQ,P/${TS.toFixed(1)}+.5);float bl=smoothstep(.40,.60,qn.r);
     vec2 u1=P/3.2,u2=mat2(.76,-.65,.65,.76)*P/3.7+.37,x1=dFdx(u1),y1=dFdy(u1),x2=dFdx(u2),y2=dFdy(u2);
     float ed=texture2D(uE,P/20.).r-.42,mr=mp.r+ed*.42,hw=.35*(1.-abs(mp.r*2.-1.));vec3 cm=vec3(0.),am=vec3(0.,0.,1.),hm=vec3(1.,.5,1.),ct=cm,at=am,h2=hm;
     bool onM=mr+hw>.34,onT=mr-hw<.60;if(onM)two(ma,mn,mm,u1,u2,x1,y1,x2,y2,bl,cm,am,hm);if(onT)two(ta,tn,tm,u1,u2,x1,y1,x2,y2,bl,ct,at,h2);
     float k=!onM?0.:!onT?1.:smoothstep(.34,.60,mr+(hm.g-h2.g)*hw);
     vec3 nn=mix(at,am*vec3(1.35,1.35,1.),k);gN=vec3(nn.x,0.,-nn.y);
     vec3 al=mix(ct*vec3(1.35,1.75,.95)*1.55,cm*vec3(1.55,1.48,1.40),k);
     float mac=qn.g;al*=mix(.72,1.22,mac);al=mix(al,al*vec3(1.12,.96,.78),smoothstep(.45,.8,qn.b)*k*.6);
     float wet=k*smoothstep(.50,.78,qn.a+mp.g*.16)*smoothstep(.75,.25,hm.g);al*=1.-.42*wet;al*=1.-.18*mp.g*k;
     gR=mix(mix(.97,h2.b,.3),mix(.93,.42,wet),k);gA=mix(h2.r,hm.r,k);al*=mix(.62,1.,gA);diffuseColor.rgb=al;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=gR;').replace('#include <normal_fragment_maps>','normal=normalize(normal+(viewMatrix*vec4(gN*1.7,0.)).xyz);')
     .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=gA;reflectedLight.indirectSpecular*=gA*gA;')};
  const ground=new THREE.Object3D(),GC=10;gg.computeBoundingBox();{const q=(TN-1)/GC,ix=[...Array(GC*GC)].map(()=>[]);for(let t=0;t<gi.length;t+=3){const a=gi[t+1],i=a%TN,j=Math.floor(a/TN),c=Math.min(GC-1,Math.floor(i/q))+GC*Math.min(GC-1,Math.floor(j/q));ix[c].push(gi[t],gi[t+1],gi[t+2])}
    for(const I of ix){const g=new THREE.BufferGeometry();for(const k in gg.attributes)g.setAttribute(k,gg.attributes[k]);g.setIndex(I);const b=new THREE.Box3(),v=V();for(const k of I)b.expandByPoint(v.fromArray(gp,k*3));g.boundingBox=b;g.boundingSphere=b.getBoundingSphere(new THREE.Sphere());const m=new THREE.Mesh(g,gm);m.receiveShadow=true;m.renderOrder=8;ground.add(m)}}scene.add(ground);
  /* 하늘 + 햇빛 */
  const sky=new THREE.Mesh(new THREE.SphereGeometry(200,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{s:{value:SUN}},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 d;uniform vec3 s;${GLSL_NOISE}void main(){vec3 n=normalize(d);float u=max(0.,n.y);float q=max(0.,dot(n,s));vec3 c=mix(vec3(1.25,1.45,1.35),vec3(.46,.78,1.35),pow(u,.55));c+=vec3(1.5,1.15,.7)*pow(q,10.)*.8+vec3(6.,4.8,3.)*pow(q,260.);float f=vn2(n.xz/(u+.25)*2.2)*.6+vn2(n.xz/(u+.25)*5.3)*.4;c=mix(c,vec3(1.7),smoothstep(.5,.85,f)*.55);
    vec2 h=vec2(atan(n.x,n.z)*16.,n.y*17.);float lf=vn2(h)*.45+vn2(h*2.7+3.)*.32+vn2(h*7.3)*.23;float b=smoothstep(.50,.30,n.y+(lf-.5)*.42);vec3 gc=mix(vec3(.05,.085,.022),vec3(.30,.40,.085),smoothstep(.42,.72,lf))*(.55+1.3*pow(q,3.)+.5*smoothstep(.0,.4,n.y));float tr=smoothstep(.47,.5,vn2(vec2(h.x*3.1,1.)))*smoothstep(.53,.5,vn2(vec2(h.x*3.1,1.)));gc=mix(gc,vec3(.035,.03,.018),tr*.7);c=mix(c,gc,b);gl_FragColor=vec4(c,1.);}`}));sky.frustumCulled=false;sky.renderOrder=-5;scene.add(sky);
  const sun=new THREE.DirectionalLight(0xffe0aa,8.6);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=2.2;const sc=sun.shadow.camera,SR=35;Object.assign(sc,{left:-SR,right:SR,top:SR,bottom:-SR,near:1,far:130});sun.target.position.set(0,0,0);scene.add(sun,sun.target);
  /* 식생 */
  const leafMat=(k=1,o={})=>{const m=new THREE.MeshStandardMaterial({map:la,alphaMap:lm,normalMap:ln,normalScale:new THREE.Vector2(.8,-.8),alphaTest:.42,roughness:.56,side:THREE.DoubleSide,...o});m.alphaToCoverage=true;
    m.onBeforeCompile=s=>{s.uniforms.uT=U.uT;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aB;varying float vAo;'+WIND).replace('#include <project_vertex>',`vAo=aB.y;
      vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      mvPosition=instanceMatrix*mvPosition;
      #endif
      mvPosition.xyz+=windAt(mvPosition.xyz,aB.x);transformed=mvPosition.xyz;mvPosition=viewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`).replace('#include <worldpos_vertex>','vec4 worldPosition=vec4(transformed,1.);');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAo;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=pow(diffuseColor.rgb,vec3(.86))*vec3(1.42,1.25,1.05)*mix(.28,1.,vAo);').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+TRANS(k)).replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vAo*vAo;reflectedLight.indirectSpecular*=vAo*vAo*.16;reflectedLight.directSpecular*=.55;')};m.customProgramCacheKey=()=>'leaf'+k;return m};
  const depMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,alphaMap:lm,alphaTest:.42,side:THREE.DoubleSide});depMat.onBeforeCompile=s=>{s.uniforms.uT=U.uT;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aB;'+WIND).replace('#include <project_vertex>',`vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      mvPosition=instanceMatrix*mvPosition;
      #endif
      mvPosition.xyz+=windAt(mvPosition.xyz,aB.x);mvPosition=viewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`)};
  // 잎 한 장: 밑동에서 dir 로 뻗으며 droop 만큼 처진다
  const leaf=(cell,o,az,el,L,W,droop,fold,su=7,sv=2,wind=.05,ao0=.5,roll=0)=>{const P=[],N=[],UV=[],B=[],I=[];const u0=(cell%4)/4,v0=Math.floor(cell/4)/2;let p=o.clone(),e=el;const sx=V(Math.cos(az),0,-Math.sin(az)),d=V(),n=V();const ro=V();
    for(let i=0;i<=su;i++){const t=i/su;d.set(Math.sin(az)*Math.cos(e),Math.sin(e),Math.cos(az)*Math.cos(e));n.crossVectors(d,sx).normalize();ro.copy(sx).multiplyScalar(Math.cos(roll)).addScaledVector(n,Math.sin(roll));const nr=n.clone().multiplyScalar(Math.cos(roll)).addScaledVector(sx,-Math.sin(roll));
      for(let j=0;j<=sv;j++){const q=j/sv*2-1,x=q*W/2,f=Math.abs(q)*fold*W/2;P.push(p.x+ro.x*x+nr.x*f,p.y+ro.y*x+nr.y*f,p.z+ro.z*x+nr.z*f);const nn=nr.clone().addScaledVector(ro,-Math.sign(q)*fold*.8).normalize();N.push(nn.x,nn.y,nn.z);UV.push(u0+(.5+q*.497)/4,v0+(1-t*.992-.004)/2);B.push(wind*t*t*L,lerp(ao0,1,Math.sqrt(t)))}
      p.addScaledVector(d,L/su);e-=droop/su}
    const c=sv+1;for(let i=0;i<su;i++)for(let j=0;j<sv;j++){const a=i*c+j;I.push(a,a+1,a+c,a+1,a+c+1,a+c)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.setAttribute('aB',new THREE.Float32BufferAttribute(B,2));g.setIndex(I);return g};
  const O=V(),fern=()=>{const a=[];for(let i=0;i<11;i++)a.push(leaf(1,O,i*2.4+r()*.4,1.18-.035*i+r()*.15,.95+r()*.45,.40,1.5+r()*.5,.25,8,2,.05,.35));return mergeGeometries(a)},
    broad=(cell,n,L,W)=>{const a=[];for(let i=0;i<n;i++){const az=i*2.4+r()*.5,h=L*(.35+.75*r()),el=.9+r()*.3,tip=V(Math.sin(az)*h*.35,h,Math.cos(az)*h*.35);a.push(stem(O,tip,.018*L));a.push(leaf(cell,tip,az,el-.45,L*(.8+r()*.4),W*(.8+r()*.4),1.3+r()*.6,.22,7,4,.05,.55))}return mergeGeometries(a)},
    banana=()=>{const a=[];for(let i=0;i<9;i++)a.push(leaf(3,V(0,.25+.05*i,0),i*2.4+r()*.4,1.32-.05*i,2.5+r()*.8,.80,1.25+r()*.6,.3,10,4,.035,.45));return mergeGeometries(a)},
    bush=(cell,n,rad)=>{const a=[];for(let i=0;i<n;i++){const u=r(),th=r()*TAU,ph=Math.acos(1-u*1.12),d=V(Math.sin(ph)*Math.sin(th),Math.cos(ph),Math.sin(ph)*Math.cos(th)),q=.35+.55*Math.cbrt(r()),g=leaf(cell,d.clone().multiplyScalar(rad*q*.7).setY(Math.max(.05,d.y*rad*q)),th+(r()-.5),Math.PI/2-ph+(r()-.3)*.6,rad*.72,rad*.72,.6,.1,2,1,.05,lerp(.25,.8,q),(r()-.5)*1.2);
        const P=g.attributes.position,N=g.attributes.normal;for(let k=0;k<P.count;k++){const nn=V(P.getX(k),P.getY(k)*.8+.25*rad,P.getZ(k)).normalize().multiplyScalar(1.1).add(V(N.getX(k),N.getY(k),N.getZ(k)).multiplyScalar(.6)).normalize();N.setXYZ(k,nn.x,nn.y,nn.z)}a.push(g)}return mergeGeometries(a)};
  function stem(a,b,w){const g=leaf(5,a,0,0,1,1,0,0,1,1,0,.5),P=g.attributes.position,UV=g.attributes.uv,s=V(w,0,0);[a,a,b,b].forEach((q,i)=>{P.setXYZ(i,q.x+(i%2?w:-w),q.y,q.z);UV.setXY(i,(3+.5+(i%2?.012:-.012))/4,i<2?.45:.2)});return g}
  const C=new THREE.Color(),M4=new THREE.Matrix4(),Qt=new THREE.Quaternion(),E=new THREE.Euler(),S3=V();const stat=[];
  const scatter=(geo,mat,n,pos,{s0=.8,s1=1.3,tint=[.8,1.15],tilt=.12,cast=true,dy=-.04}={})=>{const m=new THREE.InstancedMesh(geo,mat,n);let k=0,g=0,avg=0;const pts=[];while(k<n&&g++<n*30){const p=pos(k);if(!p)continue;pts.push(p);avg+=Math.hypot(p.x,p.z);k++}pts.sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z);m.renderOrder=1+avg/Math.max(1,k)*.1;k=0;for(const p of pts){const s=lerp(s0,s1,r())*(p.s||1);E.set((r()-.5)*tilt,r()*TAU,(r()-.5)*tilt);Qt.setFromEuler(E);M4.compose(V(p.x,(p.y??height(p.x,p.z))+dy*s,p.z),Qt,S3.set(s,s*(.9+r()*.25),s));m.setMatrixAt(k,M4);const t=lerp(tint[0],tint[1],r()),y=r();m.setColorAt(k,C.setRGB(t*(.92+.25*y),t,t*(.95-.25*y)));k++}m.count=k;m.customDepthMaterial=mat===bm?undefined:depMat;m.castShadow=cast;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);stat.push(m);return m};
  const ringP=(a,b,pw=1)=>()=>{const t=r()*TAU,q=a+(b-a)*Math.pow(r(),pw);return{x:Math.sin(t)*q,z:Math.cos(t)*q}};
  const near=ringP(ARENA+.3,ARENA+8,1.3),LM=leafMat(1),bm=new THREE.MeshStandardMaterial({map:ba,normalMap:bn,normalScale:new THREE.Vector2(1.1,-1.1),roughness:.95});
  for(let i=0;i<2;i++)scatter(fern(),LM,190,near,{s0:.8,s1:1.7,cast:false});
  scatter(broad(0,8,.75,.55),LM,150,ringP(ARENA+.6,ARENA+8,1.3),{s0:.9,s1:1.7,cast:false});scatter(broad(2,7,.85,.85),LM,110,ringP(ARENA+1.5,ARENA+9,1.2),{s0:1,s1:1.9});scatter(broad(3,10,.95,.30),LM,150,near,{s0:.9,s1:1.8,cast:false});
  for(let i=0;i<2;i++)scatter(banana(),LM,46,ringP(ARENA+2.5,ARENA+13),{s0:.9,s1:1.7});
  for(let i=0;i<2;i++){scatter(bush(4,46,1),LM,120,ringP(ARENA+2,ARENA+12),{s0:1.1,s1:2.6});scatter(bush(6,46,1),LM,90,ringP(ARENA+4,ARENA+11),{s0:1.8,s1:3.6,tint:[.7,1.05]});scatter(bush(i?6:4,84,1),LM,105,ringP(ARENA+10,ARENA+25),{s0:4,s1:8.5,tint:[.6,1.0],cast:false})}
  // 공터 안쪽의 낮은 풀포기
  const inn=()=>{const t=r()*TAU,q=ARENA*Math.sqrt(r()),x=Math.sin(t)*q,z=Math.cos(t)*q;if(mudAt(x,z)>.25||r()>smooth(7,ARENA,q)*.9+.1)return null;return{x,z}};
  const tuft=()=>{const a=[];for(let i=0;i<4;i++)a.push(leaf(5,V((r()-.5)*.1,0,(r()-.5)*.1),i*.8+r()*.3,1.45,.42,.50,.35,0,3,1,.12,.45));return mergeGeometries(a)};scatter(tuft(),LM,620,inn,{s0:.45,s1:1.15,cast:false,tint:[.95,1.35]});
  {const f=[];for(let i=0;i<7;i++)f.push(leaf(0,O,i*2.4,.75+r()*.4,.20,.14,.8,.2,3,2,.05,.55));scatter(mergeGeometries(f),LM,520,inn,{s0:.5,s1:1.3,cast:false})}
  {const f=[];for(let i=0;i<7;i++)f.push(leaf(1,O,i*2.4,1.0+r()*.2,.55,.2,1.4,.25,5,2,.05,.45));scatter(mergeGeometries(f),LM,110,()=>{const p=inn();return p&&Math.hypot(p.x,p.z)>19?p:null},{s0:.6,s1:1.2,cast:false})}
  // 나무
  const trunk=sd=>{const q=rng(sd),H=26,nu=30,nv=18,P=[],UV=[],I=[],b1=q()*6,ph=q()*6;for(let i=0;i<=nu;i++){const t=(i/nu)**1.5,y=t*H-.6,rr=.42*(1-t*.55);for(let j=0;j<=nv;j++){const a=j/nv*TAU,fl=Math.exp(-Math.max(0,y)*1.15),ro=1+fl*(.9+1.15*Math.pow(.5+.5*Math.cos(a*5+ph),3))+.05*Math.sin(a*3+y*.4);P.push(Math.cos(a)*rr*ro+Math.sin(t*3+b1)*.9*t,y,Math.sin(a)*rr*ro+Math.cos(t*2.4+b1)*.8*t-Math.cos(b1)*0);UV.push(j/nv*2,y/2.6)}}for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j;I.push(a,a+nv+1,a+1,a+1,a+nv+1,a+nv+2)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();return g};
  const tp=[],tree=()=>{for(let k=0;k<40;k++){const t=r()*TAU,q=ARENA+3+30*Math.pow(r(),.9),x=Math.sin(t)*q,z=Math.cos(t)*q;if(tp.every(p=>Math.hypot(p.x-x,p.z-z)>2.9)){const p={x,z,s:.55+r()*1.0};tp.push(p);return p}}return null};
  for(let i=0;i<3;i++)scatter(trunk(5+i),bm,44,tree,{s0:.9,s1:1.1,tint:[.75,1.1],tilt:.07,dy:0});
  // 우듬지: 햇빛이 얼룩지게
  {const cards=[];for(const p of tp){const H=(13+r()*9),dq=Math.hypot(p.x,p.z),sd=(p.x*SUN.x+p.z*SUN.z)/dq/Math.hypot(SUN.x,SUN.z),n=dq<ARENA+16?(sd>.25?9:22):14;for(let k=0;k<n;k++){const a=r()*TAU,q=5.2*Math.sqrt(r())*(.7+.5*p.s);cards.push({x:p.x+Math.sin(a)*q,z:p.z+Math.cos(a)*q,y:height(p.x,p.z)+H*(.42+.66*r())*(.75+.35*p.s)})}}
    const g=leaf(6,V(0,-.5,0),0,.5,1,1.05,.5,.12,2,2,.03,.75);const l2=leaf(6,V(0,-.3,0),2.3,.2,1,1.05,.6,.12,2,2,.03,.7);scatter(mergeGeometries([g,l2]),leafMat(1.35),cards.length,i=>cards[i],{s0:2.6,s1:4.4,tilt:1.5,tint:[.7,1.05]})}
  // 덩굴
  {const g=[];for(let i=0;i<3;i++){const q=leaf(7,V(0,0,0),i*2.1,-Math.PI/2+.02,4.5,1.5,0,0,5,1,.02,.9);g.push(q)}const P=mergeGeometries(g);/* 그림 위쪽이 매달린 쪽 */const uv=P.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,.5+(1-(uv.getY(i)-.5)*2)*.5);scatter(P,LM,16,()=>{const p=tp[Math.floor(r()*tp.length)];if(Math.hypot(p.x,p.z)>ARENA+16)return null;const a=r()*TAU;return{x:p.x+Math.sin(a)*1.6,z:p.z+Math.cos(a)*1.6,y:7+r()*6}},{s0:.9,s1:1.6,tilt:.05})}
  // 맨흙 위의 흙덩이·자갈·낙엽·나뭇가지
  {const cg=new THREE.IcosahedronGeometry(1,0),P=cg.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=.82+.32*noise2(x*1.9+y*1.1+5,z*1.9-y*.7);P.setXYZ(i,x*k,y*k*.72,z*k)}cg.computeVertexNormals();
    const cm=new THREE.MeshStandardMaterial({map:ma,roughness:1,color:0xffffff});const m=new THREE.InstancedMesh(cg,cm,3400);let k=0;while(k<3400){const a=r()*TAU,q=23*Math.sqrt(r()),x=Math.sin(a)*q,z=Math.cos(a)*q;if(r()>mudAt(x,z)*1.1)continue;const s=.014+.085*Math.pow(r(),4.6);E.set(r()*6,r()*6,r()*6);M4.compose(V(x,height(x,z)+s*.22,z),Qt.setFromEuler(E),S3.set(s*(.8+r()*.6),s,s));m.setMatrixAt(k,M4);const t=1.0+r()*.8;m.setColorAt(k,C.setRGB(t,t*.95,t*.88));k++}m.receiveShadow=true;m.frustumCulled=false;scene.add(m);stat.push(m);
    const lg=leaf(0,V(0,0,-.5),0,.1,1,.55,.35,.25,3,2,0,.95),L2=new THREE.InstancedMesh(lg,new THREE.MeshStandardMaterial({map:la,alphaMap:lm,alphaTest:.42,side:THREE.DoubleSide,roughness:.8}),1500);const LC=[[2.2,1.0,.55],[1.7,.75,.5],[2.8,1.5,.7],[1.2,1.05,.9],[1.3,.65,.5]];for(let i=0;i<1500;i++){const a=r()*TAU,q=ARENA*Math.sqrt(r()),x=Math.sin(a)*q,z=Math.cos(a)*q,s=.05+r()*.075;E.set((r()-.5)*.7,r()*6.3,(r()-.5)*.9);M4.compose(V(x,height(x,z)+.018,z),Qt.setFromEuler(E),S3.set(s,s,s));L2.setMatrixAt(i,M4);const c=LC[Math.floor(r()*5)],t=.7+r()*.6;L2.setColorAt(i,C.setRGB(c[0]*t,c[1]*t,c[2]*t))}L2.receiveShadow=true;L2.frustumCulled=false;scene.add(L2)}
  /* 풀 */
  const grass=(N,size,blades,seg,h0,w0,ring)=>{const P=[],Nn=[],A=[],I=[];for(let b=0;b<blades;b++){const a=r()*TAU,q=.10*Math.sqrt(r())*(ring?1.7:1),ox=Math.cos(a)*q,oz=Math.sin(a)*q,f=r()*TAU,L=.6+r()*.65,be=.25+r()*.75,bs=P.length/3;for(let i=0;i<=seg;i++){const t=i/seg,w=w0*(1-t*t)*.5,x=ox+Math.sin(f)*be*t*t*.55,z=oz+Math.cos(f)*be*t*t*.55;for(const s of i<seg?[-1,1]:[0]){P.push(x+Math.cos(f)*w*s/h0,t*L*(1-.25*be*t),z-Math.sin(f)*w*s/h0);Nn.push(Math.sin(f)*.55+Math.cos(f)*s*.35,.75,Math.cos(f)*.55-Math.sin(f)*s*.35);A.push(t,r())}if(i<seg){const o=bs+i*2;i<seg-1?I.push(o,o+1,o+2,o+1,o+3,o+2):I.push(o,o+1,o+2)}}}
    const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(Nn,3));g.setAttribute('aG',new THREE.Float32BufferAttribute(A,2));g.setIndex(I);/* 바둑판 조각으로 나눠 화면 밖 조각은 그리지 않는다 */const TC=ring?7:5,cell=size/TC,bins=[...Array(TC*TC)].map(()=>[]);for(let i=0;i<N;i++){const x=r()*size,z=r()*size;bins[Math.min(TC-1,x/cell|0)+TC*Math.min(TC-1,z/cell|0)].push(x,z,r(),r())}
    const u={uMud:GU.uMud,uH:{value:ht},uC:{value:V()},uT:U.uT,uMp:{value:V(0,-99,0)}};const m=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nattribute vec2 aG;attribute vec4 iP;varying vec3 vG;uniform sampler2D uMud,uH;uniform vec3 uC,uMp;${WIND}${GLSL_NOISE}`).replace('#include <beginnormal_vertex>',`float ca=cos(iP.z*6.283),sa=sin(iP.z*6.283);mat2 rt=mat2(ca,sa,-sa,ca);vec3 objectNormal=normal;objectNormal.xz=rt*objectNormal.xz;`).replace('#include <begin_vertex>',`
      vec2 wp=mod(iP.xy-uC.xz,${size.toFixed(1)})+uC.xz-${(size/2).toFixed(1)};vec4 mp=texture2D(uMud,wp/${MS}.+.5);float pat=vn2(wp*.42)*.6+vn2(wp*1.7+7.)*.4;
      float ds=distance(wp,cameraPosition.xz);float hh=${h0.toFixed(3)}*(.50+1.05*iP.w)*(.55+.85*pat);hh*=1.-smoothstep(.18,.62,mp.r+(iP.w-.5)*.45);hh*=1.-.72*smoothstep(.1,.7,mp.g);
      hh*=${ring?`smoothstep(${(ring-4).toFixed(1)},${(ring+2).toFixed(1)},ds)`:'1.'}*smoothstep(${(size*.5).toFixed(1)},${(size*.5-4).toFixed(1)},max(abs(wp.x-uC.x),abs(wp.y-uC.z)));
      vec3 q=position;q.xz=rt*q.xz;vec3 transformed=q*hh;transformed.y-=step(hh,.008)*5.;vec3 wn=windAt(vec3(wp.x,0.,wp.y),.16*hh/.1*.1);transformed.xz+=wn.xz*aG.x*aG.x+${''}normalize(vec2(iP.z-.5,iP.w-.5)+.001)*mp.g*aG.x*.05;
      vec2 huv=(wp/${TS}.+.5)*${((TN-1)/TN).toFixed(6)}+${(.5/TN).toFixed(6)};transformed+=vec3(wp.x,texture2D(uH,huv).r,wp.y);
      float yl=vn2(wp*.16+30.);vec3 tip=mix(vec3(.30,.44,.065),vec3(.50,.50,.13),clamp(yl*1.1-.28+aG.y*.25,0.,1.));tip=mix(tip,vec3(.50,.43,.20),step(.90,fract(aG.y*7.3+iP.w))*.7);vG=mix(vec3(.085,.125,.026),tip,smoothstep(.0,1.,aG.x))*(.75+.5*iP.z);`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>','diffuseColor.rgb=vG;').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+TRANS(1.0))};
    m.customProgramCacheKey=()=>'grass'+size;const me=new THREE.Object3D(),tiles=bins.map((b,i)=>{const q=new THREE.InstancedBufferGeometry();q.index=g.index;for(const k in g.attributes)q.setAttribute(k,g.attributes[k]);q.setAttribute('iP',new THREE.InstancedBufferAttribute(new Float32Array(b),4));q.instanceCount=b.length/4;const t=new THREE.Mesh(q,m);t.frustumCulled=false;t.receiveShadow=true;t.cx=(i%TC+.5)*cell;t.cz=(Math.floor(i/TC)+.5)*cell;me.add(t);return t});scene.add(me);
    const sp=new THREE.Sphere(V(),cell*.72+.4),wr=(a,c)=>((a-c)%size+size)%size+c-size/2,im=c=>c>size/2-cell/2?[0,-size]:c<cell/2-size/2?[0,size]:[0];
    const cull=(F,cp)=>{const X=u.uC.value.x,Z=u.uC.value.z;for(const t of tiles){const x=wr(t.cx,X),z=wr(t.cz,Z);let on=false,d=1e9;for(const a of im(x-X))for(const b of im(z-Z)){sp.center.set(x+a,0,z+b);const e=Math.hypot(x+a-cp.x,z+b-cp.z);if((!ring||e>ring-6-cell*.72)&&Math.hypot(x+a,z+b)<ARENA+5+cell*.71&&F.intersectsSphere(sp)){on=true;d=Math.min(d,e)}}t.visible=on;t.renderOrder=-1+d*.001}};return{me,u,size,cull}};
  const gr=[grass(42000,25,6,2,.155,.0108,0),grass(70000,84,5,1,.165,.022,11)];
  const w={sun:SUN,light:sun,stamp,clear,U,grass:gr,stat,
    warm(R,scene,cam){ // 주변을 찍어 간접광으로 쓴다
      const hide=scene.children.filter(o=>o.isGroup||o.frustumCulled===false&&!o.isInstancedMesh&&o!==sky&&!gr.some(g=>g.me===o));hide.forEach(o=>o.visible=false);sun.position.copy(SUN).multiplyScalar(62);const hl=new THREE.HemisphereLight(0xfff4dc,0x5a5a28,2.0);scene.add(hl);
      for(const g of gr)g.u.uC.value.set(0,0,0);const pm=new THREE.PMREMGenerator(R);const rt=pm.fromScene(scene,.02,.1,220,{size:256,position:V(0,2.6,0)});scene.remove(hl);scene.environment=rt.texture;scene.environmentIntensity=1.3;hide.forEach(o=>o.visible=true);this.bake(R,scene,cam)},
    bake(R,scene,cam){const on=stat.filter(m=>m.castShadow),off=[];scene.traverse(o=>{if(o.isMesh&&o.castShadow&&!stat.includes(o)){off.push(o);o.castShadow=false}});
      const t=new THREE.WebGLRenderTarget(8,8);R.setRenderTarget(t);R.render(scene,cam);R.setRenderTarget(null);t.dispose();const map=sun.shadow.map;sun.shadow.map=null;on.forEach(m=>m.castShadow=false);off.forEach(o=>o.castShadow=true);
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(9),3));const c=new THREE.Mesh(g,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));c.castShadow=true;c.frustumCulled=false;scene.add(c);scene.children.unshift(scene.children.pop());
      const gl=R.getContext();c.onBeforeShadow=()=>{const S=R.properties.get(map).__webglFramebuffer,D=R.properties.get(sun.shadow.map).__webglFramebuffer,n=map.width;if(!S||!D)return;R.state.bindFramebuffer(gl.READ_FRAMEBUFFER,S);gl.blitFramebuffer(0,0,n,n,0,0,n,n,gl.DEPTH_BUFFER_BIT,gl.NEAREST);R.state.bindFramebuffer(gl.READ_FRAMEBUFFER,D)};this.sm=map},
    /* 나무·덤불·흙덩이: 보이는 것만, 가까운 것부터 */
    cull(F,cam){const cp=cam.position;for(const g of gr)g.cull(F,cp);
      for(const m of stat){let D=m.ud;if(!D){if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();const bs=m.geometry.boundingSphere,n=m.count;D=m.ud={n,M:m.instanceMatrix.array.slice(),C:m.instanceColor?.array.slice(),S:new Float32Array(n*4),d:new Float32Array(n),L:[]};for(let i=0;i<n;i++){M4.fromArray(D.M,i*16);const c=bs.center.clone().applyMatrix4(M4);D.S.set([c.x,c.y,c.z,bs.radius*M4.getMaxScaleOnAxis()+.3],i*4)}m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor?.setUsage(THREE.DynamicDrawUsage)}
        const L=D.L;L.length=0;for(let i=0;i<D.n;i++){const k=i*4;CS.center.set(D.S[k],D.S[k+1],D.S[k+2]);CS.radius=D.S[k+3];if(F.intersectsSphere(CS)){D.d[i]=CS.center.distanceToSquared(cp);L.push(i)}}
        if(D.n<2500)L.sort((a,b)=>D.d[a]-D.d[b]);const A=m.instanceMatrix.array,B=m.instanceColor?.array;for(let j=0;j<L.length;j++){const a=L[j]*16,b=j*16;for(let e=0;e<16;e++)A[b+e]=D.M[a+e];if(B){const c=L[j]*3,d=j*3;B[d]=D.C[c];B[d+1]=D.C[c+1];B[d+2]=D.C[c+2]}}
        m.count=L.length;const up=(q,z)=>{if(!q)return;q.clearUpdateRanges();if(L.length)q.addUpdateRange(0,L.length*z);q.needsUpdate=true};up(m.instanceMatrix,16);up(m.instanceColor,3)}},
    update(dt,t,M,cam){U.uT.value=performance.now()*.001;const d=V();cam.getWorldDirection(d);d.y=0;d.normalize();gr[0].u.uC.value.set(cam.position.x+d.x*9.5,0,cam.position.z+d.z*9.5);gr[1].u.uC.value.set(cam.position.x+d.x*30,0,cam.position.z+d.z*30);
      sky.position.copy(cam.position);
      if(dirty){dirty=false;mt.needsUpdate=true}}};
  return w}
