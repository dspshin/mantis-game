"""바닥(진흙·풀밭)·나무껍질·잎 아틀라스를 그려서 만든다. numpy+Pillow. 모두 이어 붙는 타일.  python3 tools/make_textures.py [mud turf bark leaf]"""
import numpy as np, os, sys, math
from PIL import Image, ImageDraw, ImageFilter
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets'); N=1024
def fnoise(rng,beta=2.0,lo=1,hi=999,ax=1.0,ay=1.0,n=N):       # 주기적인 프랙털 잡음
    fy=np.fft.fftfreq(n)*n;fx=np.fft.rfftfreq(n)*n;k=np.sqrt((fx[None]*ax)**2+(fy[:,None]*ay)**2);a=np.where((k>=lo)&(k<=hi),1/np.maximum(k,1)**(beta/2+.5),0)
    f=a*np.exp(2j*np.pi*rng.random(a.shape));x=np.fft.irfft2(f,(n,n));return (x-x.mean())/x.std()
def blur(h,s):
    n=h.shape[0];fy=np.fft.fftfreq(n);fx=np.fft.rfftfreq(h.shape[1]);return np.fft.irfft2(np.fft.rfft2(h)*np.exp(-2*(np.pi*s)**2*(fx[None]**2+fy[:,None]**2)),h.shape)
def warp(h,u,v):
    n=h.shape[0];y,x=np.mgrid[0:n,0:n];return h[(y+v).astype(int)%n,(x+u).astype(int)%n]
class Tile:
    def __init__(s,h,c): s.h=h.astype(np.float32);s.c=c.astype(np.float32);s.r=np.full(h.shape,.95,np.float32)
    def stamp(s,cx,cy,R,fn,bury=.3):       # fn(dx,dy)->(높이,마스크,색,거칠기)
        R=int(R)+2;ys=np.arange(int(cy)-R,int(cy)+R+1);xs=np.arange(int(cx)-R,int(cx)+R+1);dx,dy=np.meshgrid(xs-cx,ys-cy);z,m,c,ro=fn(dx.astype(np.float32),dy.astype(np.float32));iy=ys%N;ix=xs%N;g=np.ix_(iy,ix)
        H=s.h[g];base=float(np.percentile(H[m],60)) if m.any() else 0;t=base+z;w=m&(t>H)
        if not w.any(): return
        H2=H.copy();H2[w]=t[w];s.h[g]=H2;C=s.c[g];C[w]=c[w] if c.ndim==3 else c;s.c[g]=C;Q=s.r[g];Q[w]=ro;s.r[g]=Q
    def save(s,name,px,nstr=1.0,aok=1.0):  # px: 1픽셀의 높이 단위
        h=s.h/px;gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*nstr;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*nstr;n=np.stack([-gx,gy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
        ao=np.ones_like(h)
        for q,k in((2,.10),(5,.075),(12,.05),(30,.025)): ao*=np.clip(1-k*aok*np.maximum(0,blur(h,q)-h),.25,1)
        hh=s.h-blur(s.h,90);hh=np.clip((hh-np.percentile(hh,1))/(np.percentile(hh,99)-np.percentile(hh,1)),0,1)
        Image.fromarray((np.clip(s.c,0,1)*255).astype(np.uint8)).save(f'{OUT}/{name}_a.jpg',quality=92);Image.fromarray(((n*.5+.5)*255).round().astype(np.uint8)).save(f'{OUT}/{name}_n.png')
        Image.fromarray((np.stack([ao,hh,np.clip(s.r,0,1)],-1)*255).astype(np.uint8)).save(f'{OUT}/{name}_m.png');print(name,'ok',flush=True)
def lump(rng,a,b,th,hgt,col,ro,rough=.25,flat=2.2):
    c,s=math.cos(th),math.sin(th);p=rng.random(6)*6.28;fr=rng.integers(2,6,3);lx,ly=rng.normal(0,.35,2)
    def f(dx,dy):
        u=(dx*c+dy*s)/a;v=(-dx*s+dy*c)/b;an=np.arctan2(v,u);r=np.hypot(u,v)*(1+rough*(.5*np.sin(fr[0]*an+p[0])+.3*np.sin(fr[1]*an+p[1])+.2*np.sin((fr[2]+3)*an+p[2])));m=r<1
        fac=rough*.35*(np.abs(np.sin(u*2.3+p[3]))+np.abs(np.sin(v*2.9+p[4])));z=hgt*(np.maximum(0,1-r**flat)**.5)*(1-fac*.6)*(1+lx*u*.5+ly*v*.5);k=1+.25*(np.sin(u*9+p[3])*np.sin(v*8+p[4]))*rough+.15*lx*u
        return z,m,col[None,None]*k[...,None],ro
    return f
def leaffn(rng,L,W,th,lift,col,ro=.7):
    c,s=math.cos(th),math.sin(th);cv=rng.normal(0,.25);tw=rng.normal(0,.5);p=rng.random(3)*6
    def f(dx,dy):
        u=(dx*c+dy*s)/L;v=(-dx*s+dy*c)/W-cv*(u*u)*L/W*.5;w=np.maximum(0,1-np.abs(u)**2.2)**.9*(1-.25*u);m=(np.abs(u)<1)&(np.abs(v)<w)
        vein=np.exp(-(v/.06)**2)+.5*np.exp(-((((u*5+np.abs(v)*1.1)%1)-.5)/.10)**2);z=lift*(.5+.5*u*tw+.45*np.abs(v)**1.5+.18*np.sin(u*4+p[0]))+vein*lift*.06;k=(.8+.3*np.sin(u*3+p[1])*np.sin(v*3+p[2]))*(1+.28*vein)
        return z,m,col[None,None]*k[...,None],ro
    return f
def stroke(t,rng,x,y,th,L,w,hgt,col,bend,ro=.8,taper=True,seg=None):      # 잔가지·풀잎: 작은 공을 이어 찍는다
    n=seg or max(4,int(L/max(1.2,w*.7)))
    for i in range(n):
        u=i/(n-1);a=th+bend*u;x+=math.cos(a)*L/n;y+=math.sin(a)*L/n;r=w*(1-.8*u if taper else 1);R=max(1,int(r)+1)
        xs=np.arange(int(x)-R,int(x)+R+1);ys=np.arange(int(y)-R,int(y)+R+1);dx,dy=np.meshgrid(xs-x,ys-y);d=(dx*dx+dy*dy)/max(.8,r*r);m=d<1;g=np.ix_(ys%N,xs%N);z=t['b']+hgt*(math.sin(math.pi*min(1,u*.8+.15)))+np.sqrt(np.maximum(0,1-d))*r*t['px']*.8;T=t['T'];H=T.h[g];k=m&(z>H);H[k]=z[k];T.h[g]=H;C=T.c[g];C[k]=col*(.75+.35*u);T.c[g]=C;Q=T.r[g];Q[k]=ro;T.r[g]=Q
def soil(rng,c1,c2,amp):
    h=fnoise(rng,2.2,1,300)*.5+fnoise(rng,1.0,8,400)*.28;d=np.abs(fnoise(rng,1.8,4,120));h=h-.35*np.exp(-d*3);h=warp(h,fnoise(rng,2.4,2,40)*9,fnoise(rng,2.4,2,40)*9);h=h*amp;t=np.clip(.5+.35*(h/h.std())+.22*fnoise(rng,1.4,3,200),0,1)[...,None];return h,np.array(c1)*(1-t)+np.array(c2)*t
def mud():                        # 한 타일 = 3.2 m → 1픽셀 3.1 mm
    rng=np.random.default_rng(3);px=1/320.;h,c=soil(rng,(.145,.098,.062),(.33,.235,.155),.018);T=Tile(h,c)
    for n,a,b in((1500,2,5),(900,5,11),(230,11,20),(36,20,32)):
        for _ in range(n):
            r=rng.uniform(a,b);k=rng.random();col=np.array((.30,.215,.14))*(.50+.75*k) if rng.random()<.965 else np.array((.27,.24,.20))*(.6+.5*k);T.stamp(*rng.random(2)*N,r*1.6,lump(rng,r,r*rng.uniform(.6,1),rng.random()*6.3,r*px*rng.uniform(.45,.85),col,.93,.34 if r<9 else .15))
    S=dict(T=T,px=px,b=0)
    for _ in range(150):
        x,y=rng.random(2)*N;S['b']=float(T.h[int(y),int(x)]);stroke(S,rng,x,y,rng.random()*6.3,rng.uniform(25,120),rng.uniform(1.2,3.2),.010,np.array((.27,.19,.12))*rng.uniform(.6,1.3),rng.normal(0,.8),taper=False)
    LC=[(.42,.27,.12),(.34,.20,.09),(.50,.36,.17),(.25,.27,.09),(.28,.17,.10)]
    for _ in range(190): L=rng.uniform(9,26);T.stamp(*rng.random(2)*N,L*1.3,leaffn(rng,L,L*rng.uniform(.34,.55),rng.random()*6.3,.016,np.array(LC[rng.integers(5)])*rng.uniform(.6,1.15)))
    for _ in range(900): r=rng.uniform(1.5,5);T.stamp(*rng.random(2)*N,r*1.6,lump(rng,r,r*.8,rng.random()*6.3,r*px*.7,np.array((.26,.185,.12))*rng.uniform(.5,1.25),.93,.3))
    d=blur(T.h,14)-T.h;T.c*=np.clip(1.08-d*14,.55,1.1)[...,None];T.save('mud',px,1.15)
def turf():
    rng=np.random.default_rng(8);px=1/320.;h,c=soil(rng,(.10,.085,.045),(.20,.17,.085),.014);T=Tile(h,c);S=dict(T=T,px=px,b=0)
    for _ in range(300): r=rng.uniform(3,9);T.stamp(*rng.random(2)*N,r*1.6,lump(rng,r,r*.8,rng.random()*6.3,r*px*.6,np.array((.24,.18,.11))*rng.uniform(.6,1.2),.93))
    den=fnoise(rng,1.8,2,40)
    for i in range(8200):
        x,y=rng.random(2)*N
        if den[int(y),int(x)]<-1.0: continue
        q=i/8200;g=np.array((.20,.30,.07)) if rng.random()<.78 else np.array((.42,.38,.19));S['b']=float(T.h[int(y),int(x)])*.6;stroke(S,rng,x,y,rng.random()*6.3,rng.uniform(16,44),rng.uniform(1.1,2.1),.006+.020*q,g*rng.uniform(.55,1.25)*(.65+.5*q),rng.normal(0,.9),seg=14)
    for _ in range(420):      # 토끼풀
        x,y=rng.random(2)*N;th=rng.random()*6.3;r=rng.uniform(4,7)
        for k in range(3): a=th+k*2.094;T.stamp(x+math.cos(a)*r*.9,y+math.sin(a)*r*.9,r*1.4,leaffn(rng,r,r*.85,a,.010,np.array((.19,.33,.09))*rng.uniform(.7,1.3)))
    for _ in range(60): L=rng.uniform(8,20);T.stamp(*rng.random(2)*N,L*1.3,leaffn(rng,L,L*.45,rng.random()*6.3,.014,np.array((.40,.27,.13))*rng.uniform(.6,1.1)))
    T.save('turf',px,.9,.8)
def bark():
    rng=np.random.default_rng(5);r=1-np.abs(fnoise(rng,1.7,3,90,1.0,3.2));r=warp(r,fnoise(rng,2.2,2,30)*10,fnoise(rng,2.2,2,30)*16);pl=fnoise(rng,1.2,6,200,1,2.2)*.18;h=(r*.5+pl+fnoise(rng,.8,40,400)*.05)*.02
    t=np.clip((h-h.min())/(h.max()-h.min()),0,1);t=np.clip((t-.35)*2,0,1)[...,None];c=np.array((.11,.085,.062))*(1-t)+np.array((.34,.28,.21))*t;mo=np.clip(fnoise(rng,1.9,1,60)*.5+fnoise(rng,1,20,300)*.25-.1,0,1)[...,None];c=c*(1-mo)+np.array((.17,.23,.07))*mo*(.5+.6*t);l=np.clip(fnoise(rng,1.6,3,80)-1.35,0,1)[...,None];c=c*(1-l)+np.array((.50,.53,.45))*l;T=Tile(h,c);T.save('bark',1/330.,1.0)
# ───────── 잎 아틀라스: 4×2 칸, 칸마다 512
def leafatlas():
    Q=1024;rng=np.random.default_rng(11);A=Image.new('RGB',(4*Q,2*Q),(52,84,26));M=Image.new('L',(4*Q,2*Q),0);H=Image.new('L',(4*Q,2*Q),96)
    da,dm,dh=ImageDraw.Draw(A),ImageDraw.Draw(M),ImageDraw.Draw(H);col=lambda b,k=1.0:tuple(int(max(0,min(255,v*k))) for v in b)
    def poly(p,c,hv=128): da.polygon(p,fill=c);dm.polygon(p,fill=255);dh.polygon(p,fill=hv)
    def line(p,w,c,hv,a=False):
        da.line(p,fill=c,width=int(w),joint='curve');dh.line(p,fill=hv,width=int(w),joint='curve')
        if a: dm.line(p,fill=255,width=int(w),joint='curve')
    def blade(x0,y0,ang,L,W,base,shape=lambda u:math.sin(math.pi*min(1,u**.72))**.85,veins=9,bend=0.0,serr=0,split=0,midc=None):
        mid=[];a=ang;x,y=x0,y0;n=48
        for i in range(n+1): mid.append((x,y,a));x+=math.cos(a)*L/n;y+=math.sin(a)*L/n;a+=bend/n
        ed=lambda i,s:(lambda m,w:(m[0]-math.sin(m[2])*w*s,m[1]+math.cos(m[2])*w*s))(mid[i],W*max(.0,shape(i/n))*(1+serr*math.sin(i*2.6)));lt=[ed(i,1) for i in range(n+1)];rt=[ed(i,-1) for i in range(n+1)]
        k=rng.uniform(.86,1.14);poly([m[:2] for m in mid]+lt[::-1],col(base,k*1.05),138);poly([m[:2] for m in mid]+rt[::-1],col(base,k*.93),118)
        vc=midc or col(base,1.55)
        for j in range(1,veins):
            i=int(j/veins*n*.93)+1
            for s,E in((1,lt),(-1,rt)):
                e=min(n,i+int(n*.13));q=[mid[i][:2],((mid[i][0]+E[e][0])/2+(E[e][0]-E[i][0])*-.06,(mid[i][1]+E[e][1])/2),E[e]];line(q,max(1,L/260),col(base,1.28),175)
                if split and j%2==0:                 # 갈라진 잎
                    m0=(mid[i][0]*.42+E[e][0]*.58,mid[i][1]*.42+E[e][1]*.58);e2=min(n,e+2);dm.polygon([m0,(E[e][0]+(E[e][0]-m0[0])*.3,E[e][1]+(E[e][1]-m0[1])*.3),(E[e2][0]+(E[e2][0]-m0[0])*.3,E[e2][1]+(E[e2][1]-m0[1])*.3)],fill=0)
        line([m[:2] for m in mid],max(2,L/95),vc,215);return mid
    X=lambda i:(i%4*Q,i//4*Q)
    def mott(i,n,a):    # 얼룩
        ox,oy=X(i);o=Image.new('RGBA',(Q,Q),(0,0,0,0));d=ImageDraw.Draw(o)
        for _ in range(n): x,y=rng.random(2)*Q;r=rng.uniform(4,46);d.ellipse((x-r,y-r*.6,x+r,y+r*.6),fill=((190,200,90,a) if rng.random()<.45 else (10,30,6,a)))
        o=o.filter(ImageFilter.GaussianBlur(9));A.paste(Image.alpha_composite(A.crop((ox,oy,ox+Q,oy+Q)).convert('RGBA'),o).convert('RGB'),(ox,oy))
    G=(58,104,28)
    ox,oy=X(0);line([(ox+Q//2,oy+Q-2),(ox+Q//2,oy+Q-60)],14,(110,140,60),150,True);blade(ox+Q/2,oy+Q-50,-math.pi/2,Q-75,Q*.33,(52,100,30),lambda u:math.sin(math.pi*u**.62)**.75,15)
    ox,oy=X(1)                                              # 고사리
    st=[(ox+Q/2+10*math.sin(t*3),oy+Q-6-(Q-30)*t) for t in np.linspace(0,1,60)]
    for i in range(3,59):
        u=i/59;w=Q*.44*math.sin(math.pi*min(1,(u*.93+.07))**.62)**.9
        for s in(1,-1): blade(st[i][0],st[i][1],-math.pi/2+s*(1.28-.5*u),w*rng.uniform(.94,1.04),Q*.0125*(1.25-.5*u),(66,118,32),lambda q:(1-q)**.55*(.75+.25*abs(math.sin(q*30))),2,-s*.35)
    line(st,7,(112,128,50),220,True)
    ox,oy=X(2);line([(ox+Q//2,oy+Q-2),(ox+Q//2,oy+Q-90)],14,(110,140,60),150,True);blade(ox+Q/2,oy+Q-80,-math.pi/2,Q-110,Q*.43,(38,84,28),lambda u:min(1,u*9+.25)**.5*math.sin(math.pi*(u*.80+.18))**.8,13,split=1)
    ox,oy=X(3);blade(ox+Q/2,oy+Q-4,-math.pi/2,Q-14,Q*.20,(84,134,40),lambda u:min(1,u*7+.12)*(1-u**5)**.7,30,midc=(178,196,104))
    for cell,cnt,bs,ln in((4,26,(64,112,30),.26),(6,46,(50,96,26),.20)):       # 잔가지
        ox,oy=X(cell)
        for b in range(5 if cell==6 else 3):
            a=-math.pi/2+(b-(2 if cell==6 else 1))*(.42 if cell==6 else .5);L=Q*(.80 if abs(b-(2 if cell==6 else 1))<1 else .68);P=[(ox+Q/2+math.cos(a)*L*t,oy+Q-4+math.sin(a)*L*t+40*t*t) for t in np.linspace(0,1,12)];line(P,7,(86,74,44),170,True);m=cnt//(5 if cell==6 else 3)+1
            for k in range(m):
                t=(k+1)/m;i=min(11,int(t*11));blade(P[i][0],P[i][1],a+(1 if k%2 else -1)*rng.uniform(.5,1.15)*(1 if k<m-1 else .1),Q*ln*rng.uniform(.75,1.1),Q*ln*.24,bs,lambda u:math.sin(math.pi*u**.7)**.9,6,rng.normal(0,.3))
    ox,oy=X(5)                                              # 풀포기
    for k in range(34): blade(ox+Q/2+rng.normal(0,26),oy+Q-3,-math.pi/2+rng.normal(0,.30),Q*rng.uniform(.55,.98),Q*.011,(92,134,42) if rng.random()<.8 else (150,140,72),lambda u:(1-u)**.5,2,rng.normal(0,1.0))
    ox,oy=X(7)                                              # 늘어진 덩굴
    for b in range(4):
        x=ox+Q*(.17+.22*b);P=[(x+18*math.sin(t*7+b),oy+2+(Q*rng.uniform(.9,.99))*t) for t in np.linspace(0,1,26)];line(P,6,(80,78,40),170,True)
        for i in range(1,26): blade(P[i][0],P[i][1],math.pi/2+(1 if i%2 else -1)*rng.uniform(.6,1.2),Q*.095*rng.uniform(.7,1.2),Q*.036,(70,116,34),lambda u:math.sin(math.pi*u**.55)**.8,5)
    for i,(n,a) in enumerate(((240,60),(70,40),(240,55),(200,55),(150,50),(60,40),(150,55),(100,45))): mott(i,n,a)
    S=(4*512,2*512);a=np.asarray(A).astype(np.float32);m=np.asarray(M).astype(np.float32)/255
    bg=np.asarray(Image.fromarray((a*m[...,None]).astype(np.uint8)).resize((64,32),Image.BOX)).astype(np.float32);mw=np.asarray(M.resize((64,32),Image.BOX)).astype(np.float32)[...,None]/255;bg=Image.fromarray(np.clip(bg/np.maximum(mw,.05),0,255).astype(np.uint8)).resize(A.size,Image.BILINEAR);a=a*m[...,None]+np.asarray(bg)*(1-m[...,None])   # 가장자리 색 번짐 방지
    Image.fromarray(a.astype(np.uint8)).resize(S,Image.LANCZOS).save(f'{OUT}/leaf_a.jpg',quality=92);M.resize(S,Image.LANCZOS).save(f'{OUT}/leaf_m.png')
    h=np.asarray(H.filter(ImageFilter.GaussianBlur(3)).resize(S,Image.LANCZOS)).astype(np.float32)/255*5;gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*3;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*3;n=np.stack([-gx,gy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);Image.fromarray(((n*.5+.5)*255).astype(np.uint8)).save(f'{OUT}/leaf_n.png');print('leaf ok')
for k in sys.argv[1:] or ['mud','turf','bark','leaf']: dict(mud=mud,turf=turf,bark=bark,leaf=leafatlas)[k]()
