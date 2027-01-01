"""사람 모델 굽기: SDF 몸 → 천 시뮬레이션 옷 → 저폴리 + 노멀/마스크/AO 텍스처.
   Blender -b --factory-startup -P tools/make_humans.py -- <변형 번호들> """
import bpy, bmesh, numpy as np, openvdb as vdb, math, os, sys, json, struct, time
from mathutils import Vector, kdtree
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); OUT=os.path.join(ROOT,'assets'); T0=time.time()
def log(*a): print('[%5.1fs]'%(time.time()-T0),*a,flush=True)
A=lambda *v: np.array(v,dtype=np.float32)
# 게임과 같은 관절 (x=왼쪽, y=위, z=앞)
J=dict(HL=A(.095,.92,0),SL=A(.185,1.43,-.01),HD=A(0,1.66,.02),EL=A(.376,1.212,-.02),WL=A(.533,1.006,.02),KL=A(.105,.50,.012),AL=A(.115,.085,-.025),TL=A(.13,.03,.125))
M=lambda p: p*A(-1,1,1)
# ───────── SDF
class Field:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,np.float32);s.h=h;s.n=[int(math.ceil((b-a)/h))+1 for a,b in zip(lo,hi)]
        g=np.meshgrid(*[lo[i]+np.arange(s.n[i],dtype=np.float32)*h for i in range(3)],indexing='ij');s.X,s.Y,s.Z=g
        s.d=np.full(s.n,1.0,np.float32)
    def add(s,d,k=.02):
        if k<=0: s.d=np.minimum(s.d,d);return
        q=np.clip(.5+.5*(s.d-d)/k,0,1); s.d=s.d*(1-q)+d*q-k*q*(1-q)
    def sub(s,d,k=.01):
        d=-d;q=np.clip(.5-.5*(s.d-d)/k,0,1); s.d=s.d*(1-q)+d*q+k*q*(1-q)
    def ell(s,c,r):
        c=np.asarray(c);r=np.asarray(r);x=(s.X-c[0]);y=(s.Y-c[1]);z=(s.Z-c[2])
        k0=np.sqrt((x/r[0])**2+(y/r[1])**2+(z/r[2])**2);k1=np.sqrt((x/r[0]**2)**2+(y/r[1]**2)**2+(z/r[2]**2)**2)
        return k0*(k0-1)/np.maximum(k1,1e-6)
    def cone(s,a,b,ra,rb,sz=1.0):
        a=np.asarray(a,np.float32);b=np.asarray(b,np.float32);ba=b-a;L=float(ba@ba)
        px,py,pz=s.X-a[0],s.Y-a[1],s.Z-a[2];t=np.clip((px*ba[0]+py*ba[1]+pz*ba[2])/L,0,1)
        return np.sqrt((px-t*ba[0])**2+(py-t*ba[1])**2+((pz-t*ba[2])/sz)**2)-(ra+(rb-ra)*t)
    def path(s,pts,rs,k=.02,sz=1.0):
        for i in range(len(pts)-1): s.add(s.cone(pts[i],pts[i+1],rs[i],rs[i+1],sz),k)
    def mesh(s,name,iso=0.0):
        g=vdb.FloatGrid(1.0);g.copyFromArray(np.ascontiguousarray(s.d));p,q=g.convertToQuads(iso);p=np.asarray(p)*s.h+s.lo
        return to_mesh(name,p,np.asarray(q))
def to_mesh(name,p,f):          # 게임 좌표 → Blender(Z 위)
    me=bpy.data.meshes.new(name);me.from_pydata(np.stack([p[:,0],-p[:,2],p[:,1]],1).tolist(),[],[list(map(int,q)) for q in f]);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));return o
def verts(o):
    a=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',a);a=a.reshape(-1,3);return np.stack([a[:,0],a[:,2],-a[:,1]],1)
def setv(o,p):
    o.data.vertices.foreach_set('co',np.stack([p[:,0],-p[:,2],p[:,1]],1).ravel().astype(np.float32));o.data.update()
def sel(o,*r):
    bpy.ops.object.select_all(action='DESELECT')
    for x in (o,)+r: x.select_set(True)
    bpy.context.view_layer.objects.active=o
def cut(o,keep):                # keep(무게중심 배열)->bool
    bm=bmesh.new();bm.from_mesh(o.data);c=np.array([f.calc_center_median() for f in bm.faces]);c=np.stack([c[:,0],c[:,2],-c[:,1]],1);k=keep(c)
    bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[f for f,q in zip(bm.faces,k) if not q],context='FACES')
    # 가장자리를 매끈하게
    for _ in range(6):
        b=[v for v in bm.verts if v.is_boundary];new={}
        for v in b:
            n=[e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(n)==2: new[v]=v.co*.5+(n[0].co+n[1].co)*.25
        for v,c_ in new.items(): v.co=c_
    bm.to_mesh(o.data);bm.free();o.data.update()
def apply(o):
    sel(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def decim(o,target):
    n=sum(len(p.vertices)-2 for p in o.data.polygons);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,target/n);apply(o)
def dup(o,name):
    c=o.copy();c.data=o.data.copy();c.name=name;bpy.context.scene.collection.objects.link(c);return c
def noise(p,f,seed=0):          # 부드러운 3D 값 잡음(벡터화)
    p=p*f+seed*17.3;i=np.floor(p);u=p-i;u=u*u*(3-2*u);i=i.astype(np.int64)
    def H(a,b,c):
        n=(a*374761393+b*668265263+c*2147483647+seed*1013)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff)/65535.
    r=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): r=r+H(i[:,0]+a,i[:,1]+b,i[:,2]+c)*np.where(a,u[:,0],1-u[:,0])*np.where(b,u[:,1],1-u[:,1])*np.where(c,u[:,2],1-u[:,2])
    return r*2-1
# ───────── 몸
def torso(F,b):                 # b: 체격 (fat, musc)
    f,m=b['fat'],b['musc']
    F.add(F.ell((0,.95,-.005),(.160+.035*f,.125,.112+.03*f)),.03);F.add(F.ell((0,1.09,.004+.03*f),(.138+.05*f,.15,.098+.065*f)),.05)
    F.add(F.ell((0,1.27,-.002),(.160+.018*m+.02*f,.19,.113+.01*m+.02*f)),.05)
    for s in(1,-1):
        F.add(F.ell((s*.075,1.315,.062+.012*m),(.088,.07,.050+.01*f)),.03);F.add(F.cone((0,1.49,-.022),(s*.155,1.44,-.016),.050,.044+.008*m),.03)
        F.add(F.ell((s*.175,1.415,-.008),(.062+.008*m,.066+.006*m,.062+.006*m)),.035);F.add(F.ell((s*.078,.895,-.062),(.092+.01*f,.10,.088+.01*f)),.03);F.add(F.ell((s*.11,1.24,-.05),(.07+.01*m,.14,.06)),.04)
def arm(F,b,s,r=0.0):
    f,m=b['fat'],b['musc'];S,E,W=[q*A(s,1,1) for q in(J['SL'],J['EL'],J['WL'])];mix=lambda a,c,t:a+(c-a)*t
    F.path([S,mix(S,E,.45),E],[.052+.006*m+.008*f+r,.049+.009*m+.008*f+r,.039+.003*f+r],.025);F.path([E,mix(E,W,.28),mix(E,W,.75),W],[.039+r,.043+.005*m+.004*f+r,.031+r,.0265+r],.02)
def leg(F,b,s):
    f,m=b['fat'],b['musc'];H,K,N=[q*A(s,1,1) for q in(J['HL'],J['KL'],J['AL'])]
    F.path([H-A(0,.02,0),(H+K)/2+A(s*.008,0,.008),K],[.088+.014*f,.076+.006*m+.012*f,.054+.006*f],.03);F.path([K,A(s*.112,.37,-.022),A(s*.115,.2,-.022),N],[.052,.054+.005*m+.005*f,.040,.036],.025)
def foot(F,s,r=0.0,k=.02):
    F.add(F.cone((s*.113,.045,-.045),(s*.122,.05,.02),.036+r,.036+r),k);F.add(F.ell((s*.126,.034,.085),(.043+r,.030+r,.078+r)),k);F.add(F.cone((s*.115,.10,-.022),(s*.116,.05,-.01),.036+r,.040+r),k)
def hand(F,s):
    W=J['WL']*A(s,1,1);E=J['EL']*A(s,1,1);d=(W-E)/np.linalg.norm(W-E);fw=A(0,.12,1);fw=fw-d*(fw@d);fw/=np.linalg.norm(fw);n=np.cross(d,fw)*s   # n: 손등 바깥
    P=lambda a,b_,c:W+(d*a+fw*b_+n*c)*1.13
    F.path([P(0,0,0),P(.03,0,0)],[.026,.029],.012);F.add(F.cone(P(.045,-.017,0),P(.045,.018,0),.017,.018),.014);F.add(F.cone(P(.083,-.022,0),P(.085,.022,.002),.0135,.0135),.016);F.add(F.cone(P(.03,.0,0),P(.08,0,0),.020,.018),.02)
    for k,(y,l) in enumerate(((-.027,.055),(-.0095,.068),(.0085,.073),(.026,.064))):
        a=P(.09,y,.0);b=P(.09+l*.5,y*1.08,-.010);c=P(.09+l*.86,y*1.05,-.030);F.path([a,b,c],[.0098,.0090,.0075],.005)
    F.path([P(.022,.022,-.004),P(.055,.046,-.016),P(.088,.050,-.026)],[.0135,.0118,.0090],.012)
def head(F,b):
    f=b['fat'];F.add(F.ell((0,1.395,-.002),(.115,.075,.092)),.02);F.path([A(0,1.42,-.018),A(0,1.50,-.008),A(0,1.58,.0)],[.064+.008*f,.056+.008*f,.055+.008*f],.03)
    F.add(F.ell((0,1.688,-.014),(.0745,.090,.096)),.02);F.add(F.ell((0,1.628,.024),(.061+.006*f,.083,.068)),.03);F.add(F.ell((0,1.568,.040),(.046+.012*f,.034,.046)),.025);F.add(F.ell((0,1.549,.076),(.019,.015,.016)),.018)
    for s in(1,-1):
        F.add(F.cone((s*.010,1.679,.0865),(s*.046,1.681,.070),.0078,.0078),.016);F.add(F.ell((s*.045,1.630,.050),(.024,.021,.024)),.03)
        F.sub(F.ell((s*.032,1.655,.103),(.0165,.0095,.0165)),.010);F.add(F.ell((s*.032,1.6535,.0785),(.0145,.0115,.0140)),.003);F.add(F.cone((s*.017,1.6625,.088),(s*.047,1.661,.080),.0042,.0042),.005)
        F.add(F.ell((s*.0785,1.638,-.006),(.0095,.031,.019)),.006);F.sub(F.ell((s*.0885,1.642,-.002),(.0065,.018,.0095)),.005);F.add(F.ell((s*.0105,1.6175,.1045),(.0085,.0070,.0095)),.006)
    F.add(F.cone((0,1.664,.0905),(0,1.624,.1125),.0070,.0105),.009);F.add(F.ell((0,1.5965,.0885),(.0225,.0058,.0105)),.006);F.add(F.ell((0,1.5835,.0870),(.0190,.0072,.0105)),.006);F.sub(F.ell((0,1.590,.0990),(.021,.0016,.006)),.004)
VAR=[dict(name='a',fat=.15,musc=.5,sleeve='short',pants='jeans',hair='short'),
     dict(name='b',fat=.55,musc=.6,sleeve='long',pants='cargo',hair='cap'),
     dict(name='c',fat=.35,musc=.2,sleeve='short',pants='shorts',hair='mid'),
     dict(name='d',fat=.05,musc=.35,sleeve='hood',pants='jeans',hair='short2'),
     dict(name='e',fat=.0,musc=1.0,sleeve='tank',pants='jeans',hair='bald')]
LO,HI=(-.78,-.03,-.24),(.78,1.84,.28)
def cloth(o,pin,body,frames,shrink,grav=1.0,seed=0):
    vg=o.vertex_groups.new(name='pin');p=verts(o);w=pin(p)
    for i in np.nonzero(w>.01)[0]: vg.add([int(i)],float(w[i]),'REPLACE')
    p=p+np.random.default_rng(seed).normal(0,.0007,p.shape);setv(o,p)
    m=o.modifiers.new('c','CLOTH');s=m.settings;s.quality=7;s.mass=.25;s.tension_stiffness=s.compression_stiffness=14;s.shear_stiffness=5;s.bending_stiffness=.025;s.vertex_group_mass='pin';s.pin_stiffness=3
    s.shrink_min=shrink;s.air_damping=4;s.effector_weights.gravity=grav;m.collision_settings.distance_min=.0035;m.collision_settings.collision_quality=3;m.collision_settings.use_self_collision=False;m.point_cache.frame_start=1;m.point_cache.frame_end=frames
    sc=bpy.context.scene
    for f in range(1,frames+1): sc.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=me;sc.frame_set(1)
def smooth(o,n,fac=.5):
    m=o.modifiers.new('s','SMOOTH');m.iterations=n;m.factor=fac;apply(o)
def build(v):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
    h=.0075;B=Field(LO,HI,h);torso(B,v)
    for s in(1,-1): arm(B,v,s);leg(B,v,s);foot(B,s)
    N=Field(LO,HI,h);N.d=B.d.copy();N.path([A(0,1.42,-.018),A(0,1.50,-.008),A(0,1.58,0)],[.064,.056,.055],.03);N.add(N.ell((0,1.67,0),(.075,.10,.09)),.02);[hand(N,s) for s in(1,-1)]
    naked=N.mesh('naked');decim(naked,14000);body=B.mesh('body');log('body',len(body.data.vertices))
    body.modifiers.new('k','COLLISION');body.collision.thickness_outer=.003;body.collision.cloth_friction=8
    parts=[]
    # 바지
    P=Field((-.34,-.03,-.24),(.34,1.12,.26),.008);f=v['fat'];P.add(P.ell((0,.97,-.002),(.172+.045*f,.115,.125+.05*f)),.03);loose=dict(jeans=.004,cargo=.016,shorts=.022)[v['pants']]
    for s in(1,-1):
        P.add(P.ell((s*.078,.895,-.060),(.098+.01*f,.105,.095+.01*f)),.03);P.path([A(s*.094,.90,0),A(s*.104,.70,.006),A(s*.107,.50,.010),A(s*.113,.28,-.014),A(s*.115,.02,-.018)],[.098+.014*f+loose*.5,.088+.012*f+loose,.070+loose,.067+loose,.066+loose*.9],.02)
    low=.50 if v['pants']=='shorts' else .105
    pants=P.mesh('pants');cut(pants,lambda c:(c[:,1]<1.02)&(c[:,1]>low));cloth(pants,lambda p:np.clip((p[:,1]-.975)/.02,0,1),body,46,-.055 if v['pants']!='shorts' else -.03,1,3);smooth(pants,1);pants.modifiers.new('k','COLLISION');pants.collision.thickness_outer=.007;pants.collision.thickness_inner=.02;pants.collision.cloth_friction=3
    log('pants')
    # 윗옷
    Q=Field((-.66,.80,-.25),(.66,1.60,.29),.008);hd=.008 if v['sleeve']=='hood' else 0;tk=v['sleeve']=='tank'
    Q.add(Q.ell((0,1.28,0),(.176+.02*f+.02*v['musc']+hd,.20,.128+.02*f+hd)),.03);Q.add(Q.ell((0,1.06,.012+.02*f),(.178+.05*f+hd,.22,.140+.055*f+hd)),.05);Q.add(Q.ell((0,.90,.0),(.196+.045*f+hd,.15,.160+.05*f+hd)),.04)
    for s in(1,-1):
        Q.add(Q.cone((0,1.49,-.022),(s*.155,1.445,-.014),.060+hd,.060+hd),.03);Q.add(Q.ell((s*.178,1.415,-.008),(.066+hd,.068+hd,.068+hd)),.03)
        S,E,W=[q*A(s,1,1) for q in(J['SL'],J['EL'],J['WL'])]
        if not tk: Q.path([S,E,W],[.068+hd,.060+hd,.048+hd],.02)
    top=Q.mesh('top');axis=lambda c:np.where(np.abs(c[:,0])>.19,((np.abs(c[:,0])-.185)*.66+(1.43-c[:,1])*.75),0)
    sl=dict(short=.20,tank=.0,long=.53,hood=.535)[v['sleeve']];hem=.845 if v['sleeve']!='hood' else .87
    def keep(c):
        nk=np.hypot(c[:,0],(c[:,2]+.012)*.95);neck=~((c[:,1]>1.455+.02*(c[:,2]<0)-.10*np.maximum(0,c[:,2]))&(nk<.073))&(c[:,1]<1.52);k=(c[:,1]>hem)&neck
        return k&((np.abs(c[:,0])<.172-.45*np.maximum(0,c[:,1]-1.40)) if tk else (axis(c)<sl))
    cut(top,keep)
    cloth(top,lambda p:np.clip((p[:,1]-1.44)/.02,0,1)*(np.abs(p[:,0])<.13)+(.8*np.clip((axis(p)-.505)/.02,0,1) if sl>.5 else 0)+(.5*np.clip((hem+.02-p[:,1])/.02,0,1) if hd else 0),body,46,-.07 if not hd else -.10,1,5);smooth(top,1)
    pants.modifiers.clear();[(o.modifiers.new('ss','SUBSURF'),apply(o)) for o in (top,pants)];log('top')
    # 피부
    Sx=Field((-.68,.82,-.16),(.68,1.80,.16),.005)
    for s in(1,-1): arm(Sx,v,s);hand(Sx,s)
    skinA=Sx.mesh('arms');lim=dict(short=.13,tank=-.2,long=.47,hood=.48)[v['sleeve']];cut(skinA,lambda c:(np.abs(c[:,0])>.17)&(axis(c)>lim))
    H=Field((-.125,1.35,-.14),(.125,1.80,.15),.0030);head(H,v)
    if tk:
        K=Field((-.30,1.20,-.16),(.30,1.58,.17),.006);torso(K,v);[arm(K,v,s) for s in(1,-1)];sh=K.mesh('sh');cut(sh,lambda c:(c[:,1]>1.24)&(np.abs(c[:,0])<.29))
    hd_=H.mesh('head');cut(hd_,lambda c:c[:,1]>1.385);skins=[skinA,hd_]+([sh] if tk else [])
    if v['pants']=='shorts':
        L=Field((-.25,.05,-.12),(.25,.62,.12),.006);[leg(L,v,s) for s in(1,-1)];sk=L.mesh('shin');cut(sk,lambda c:(c[:,1]<.56)&(c[:,1]>.09));skins.append(sk)
    for o in skins: smooth(o,2)
    # 머리카락·모자·신발
    R=Field((-.13,1.50,-.16),(.13,1.84,.22),.0032);cr=R.ell((0,1.688,-.014),(.0745,.090,.096));hr=v['hair'];X,Y,Z=R.X,R.Y,R.Z
    if hr=='cap':
        R.add(np.maximum(cr-.013,1.690-.10*np.minimum(Z,.05)-Y),0);R.add(np.maximum(R.ell((0,1.700,.100),(.072,.014,.075)),-(cr-.004)),.006);R.add(R.ell((0,1.792,-.014),(.007,.006,.007)),.004)
        back=np.maximum(np.maximum(cr-.007,1.60-Y),np.maximum(Z+.01,Y-1.70));R.add(back,.004)
    elif hr!='bald':
        t=dict(short=.009,mid=.021,short2=.013)[hr];hl=1.716-.02*np.cos(X*40);side=np.where(Z>.045,hl,np.where(Z>-.012,1.655+(Z+.012)*.95,1.585));ear=(np.abs(X)>.066)&(Z>-.03)&(Z<.02);side=np.where(ear,1.668,side)
        if hr=='mid': side=np.where(Z>.045,1.702,np.where(Z>-.012,1.630,1.545))
        st=.0035*np.sin(X*260+5*np.sin(Z*50)+Y*30)*np.cos(Z*150+X*60)+.003*np.sin(Z*95+X*120);R.add(np.maximum(cr-t-st*(1+(hr=='mid')),(side-Y)*.8),0)
    extra=[]
    if hr!='bald': q=R.mesh('hair');smooth(q,1);extra.append(q)
    S_=Field((-.22,-.02,-.13),(.22,.17,.20),.0042)
    for s in(1,-1):
        foot(S_,s,.009,.02);so=np.maximum(np.abs(S_.Y-.012)-.012,np.minimum(S_.cone((s*.113,.012,-.045),(s*.126,.012,.10),.047,.054),1));S_.add(so,.003)
    S_.d=np.maximum(S_.d,S_.Y-.128);S_.d=np.maximum(S_.d,.0005-S_.Y)
    for k in range(5):
        for s in(1,-1): S_.add(S_.cone((s*.122-.020,.078-.008*k,.025+.015*k),(s*.122+.020,.078-.008*k,.025+.015*k),.0035,.0035),.003)
    shoes=S_.mesh('shoes');smooth(shoes,1);extra.append(shoes)
    if hd:  # 후드
        Hh=Field((-.2,1.30,-.24),(.2,1.60,.1),.006);Hh.add(Hh.cone((-.075,1.475,-.065),(.075,1.475,-.065),.045,.045),.0);Hh.add(Hh.ell((0,1.425,-.115),(.10,.085,.040)),.04);Hh.add(Hh.cone((.07,1.48,-.05),(.075,1.455,.04),.036,.022),.03);Hh.add(Hh.cone((-.07,1.48,-.05),(-.075,1.455,.04),.036,.022),.03);hood=Hh.mesh('hood');p=verts(hood);nn=noise(p,26,3)*.006;p[:,1]+=nn;setv(hood,p);smooth(hood,2)
    # 묶기: (고폴리, 마스크색, 저폴리 삼각형 수)
    G=[(top,(0,1,0),1900),(pants,(0,0,1),1700)]+[(o,(1,0,0),{'head':1500,'arms':1500,'sh':500,'shin':500}[o.name.split('.')[0]]) for o in skins]+[(o,(0,0,0),{'hair':520,'shoes':640}[o.name.split('.')[0]]) for o in extra]
    if hd: G.append((hood,(0,1,0),420))
    lows,highs=[],[]
    for o,c,n in G:
        mt=bpy.data.materials.new('m');mt.use_nodes=True;nt=mt.node_tree;nt.nodes.clear();e=nt.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=(*c,1);ou=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(e.outputs[0],ou.inputs[0]);o.data.materials.clear();o.data.materials.append(mt)
        l=dup(o,o.name+'_low');decim(l,n);lows.append(l);highs.append(o)
    sel(lows[0],*lows[1:]);bpy.ops.object.join();low=bpy.context.object;low.name='low';sel(highs[0],*highs[1:]);bpy.ops.object.join();high=bpy.context.object;high.name='high'
    for o in(body,): bpy.data.objects.remove(o,do_unlink=True)
    log('low tris',sum(len(p.vertices)-2 for p in low.data.polygons),'high',len(high.data.vertices));return naked,low,high
BN=['pel','spi','che','hea','uaL','faL','hdL','uaR','faR','hdR','thL','shL','ftL','thR','shR','ftR']
def rig(naked):
    ar=bpy.data.armatures.new('ar');o=bpy.data.objects.new('ar',ar);bpy.context.scene.collection.objects.link(o);sel(o);bpy.ops.object.mode_set(mode='EDIT');b3=lambda p:Vector((float(p[0]),-float(p[2]),float(p[1])))
    E=J['WL']+(J['WL']-J['EL'])*.55
    seg=[((0,.90,0),(0,1.06,0)),((0,1.08,0),(0,1.24,0)),((0,1.25,0),(0,1.46,0)),((0,1.50,-.005),(0,1.77,0))]
    for s in(1,-1): k=A(s,1,1);seg+=[(J['SL']*k,J['EL']*k),(J['EL']*k,J['WL']*k),(J['WL']*k,E*k)]
    for s in(1,-1): k=A(s,1,1);seg+=[(J['HL']*k,J['KL']*k),(J['KL']*k,J['AL']*k),(J['AL']*k,J['TL']*k)]
    for n,(a,b) in zip(BN,seg): e=ar.edit_bones.new(n);e.head=b3(a);e.tail=b3(b)
    bpy.ops.object.mode_set(mode='OBJECT');sel(o,naked);bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W=np.zeros((len(naked.data.vertices),16),np.float32);gi={g.index:BN.index(g.name) for g in naked.vertex_groups if g.name in BN}
    for i,v in enumerate(naked.data.vertices):
        for g in v.groups:
            if g.group in gi: W[i,gi[g.group]]=g.weight
    log('rig',W.sum(1).min(),W.sum(1).mean());return W
def finish(v,naked,low,high,size=1024):
    W=rig(naked);np_=verts(naked);kd=kdtree.KDTree(len(np_))
    for i,p in enumerate(np_): kd.insert(Vector(p),i)
    kd.balance();P=verts(low);LW=np.zeros((len(P),16),np.float32)
    for i,p in enumerate(P):
        for co,j,d in kd.find_n(Vector(p),6): LW[i]+=W[j]/(d+.004)
    LW/=np.maximum(LW.sum(1,keepdims=True),1e-6)
    # 머리는 단단하게, 옷자락은 골반에
    hk=np.clip((P[:,1]-1.50)/.05,0,1)*(np.abs(P[:,0])<.14);LW*=(1-hk)[:,None];LW[:,3]+=hk
    me=low.data;mid=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mid);ist=np.zeros(len(P),bool)
    for p in me.polygons:
        c=me.materials[p.material_index].node_tree.nodes['Emission'].inputs[0].default_value
        if c[1]>.5: ist[list(p.vertices)]=True
    for a in(10,13): t=LW[:,a]*ist*.6;LW[:,a]-=t;LW[:,0]+=t
    idx=np.argsort(-LW,1)[:,:4];ww=np.take_along_axis(LW,idx,1);ww/=ww.sum(1,keepdims=True)
    sel(low);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.quads_convert_to_tris();bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.004,area_weight=.3);bpy.ops.object.mode_set(mode='OBJECT')
    # 얼굴은 더 크게: 머리 정점의 uv 를 키우는 대신 전체 1024 사용
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='GPU';sc.cycles.samples=32;bk=sc.render.bake;bk.use_selected_to_active=True;bk.cage_extrusion=.014;bk.max_ray_distance=.035;bk.margin=10
    lm=bpy.data.materials.new('low');lm.use_nodes=True;tn=lm.node_tree.nodes.new('ShaderNodeTexImage');lm.node_tree.nodes.active=tn;me.materials.clear();me.materials.append(lm)
    for p in me.polygons: p.material_index=0
    naked.hide_render=True
    for kind,ty,cs in(('n','NORMAL','Non-Color'),('m','EMIT','Non-Color'),('o','AO','Non-Color')):
        sc.cycles.samples={'n':4,'m':1,'o':20}[kind];im=bpy.data.images.new(kind,size,size,alpha=False);im.colorspace_settings.name=cs;tn.image=im;im.generated_color=(.5,.5,1,1) if kind=='n' else (0,0,0,1)
        sel(high,low);bpy.context.view_layer.objects.active=low;bpy.ops.object.bake(type=ty);px=np.empty(size*size*4,np.float32);im.pixels.foreach_get(px)
        if kind=='o': px=np.clip(px,0,1);im.pixels.foreach_set(px)
        im.filepath_raw=os.path.join(OUT,f'man_{v["name"]}_{kind}.png');im.file_format='PNG';im.save();log('bake',kind,float(px.reshape(-1,4)[:,:3].mean()))
    me.calc_tangents();nl=len(me.loops);vi=np.empty(nl,np.int32);me.loops.foreach_get('vertex_index',vi);uv=np.empty(nl*2,np.float32);me.uv_layers.active.data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
    no=np.empty(nl*3,np.float32);me.loops.foreach_get('normal',no);no=no.reshape(-1,3);ta=np.empty(nl*3,np.float32);me.loops.foreach_get('tangent',ta);ta=ta.reshape(-1,3);bs=np.empty(nl,np.float32);me.loops.foreach_get('bitangent_sign',bs)
    cv=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1);no,ta=cv(no),cv(ta);key=np.concatenate([vi[:,None],np.round(uv*8192),np.round(no*64),np.round(ta*16),bs[:,None]],1);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    tri=np.array([p.loop_indices[:] for p in me.polygons]).reshape(-1,3);ix=inv[tri].astype(np.uint16).ravel();fi=first;n=len(fi)
    bl=[P[vi[fi]].astype('<f4'),no[fi].astype('<f4'),np.concatenate([ta[fi],bs[fi][:,None]],1).astype('<f4'),uv[fi].astype('<f4'),idx[vi[fi]].astype('<f4'),ww[vi[fi]].astype('<f4'),ix.astype('<u2')]
    with open(os.path.join(OUT,f'man_{v["name"]}.bin'),'wb') as f: f.write(struct.pack('<II',n,len(ix)));[f.write(b.tobytes()) for b in bl]
    log('saved',v['name'],n,'verts',len(ix)//3,'tris')
def preview(high,name):
    sc=bpy.context.scene;cols={(0,1,0):(.30,.36,.45),(0,0,1):(.13,.2,.32),(1,0,0):(.62,.42,.30),(0,0,0):(.05,.04,.035)}
    for m in high.data.materials:
        nt=m.node_tree;e=nt.nodes['Emission'];c=tuple(int(round(x)) for x in e.inputs[0].default_value[:3]);b=nt.nodes.new('ShaderNodeBsdfPrincipled');b.inputs['Base Color'].default_value=(*cols[c],1);b.inputs['Roughness'].default_value=.8;nt.links.new(b.outputs[0],nt.nodes['Material Output'].inputs[0])
    for o in bpy.data.objects: o.hide_render=o is not high
    cd=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cd);sc.collection.objects.link(co);sc.camera=co;cd.lens=70
    l=bpy.data.lights.new('s','SUN');l.energy=3.5;l.angle=.05;lo=bpy.data.objects.new('s',l);sc.collection.objects.link(lo);lo.rotation_euler=(.9,.2,.6);w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.55,.6,1);w.node_tree.nodes['Background'].inputs[1].default_value=.6
    sc.render.resolution_x=560;sc.render.resolution_y=900;sc.cycles.samples=24
    for k,(p,t,ln) in enumerate((((.9,-4.2,1.3),(0,0,.92),70),((-1.5,4.0,1.3),(0,0,.92),70),((.35,-1.3,1.68),(0,0,1.62),85))):
        co.location=p;cd.lens=ln;co.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler();sc.render.filepath=f'{PV}/{name}{k}.png';bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:];PV=a[0]
    bpy.ops.wm.read_factory_settings(use_empty=True);pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='METAL';pr.get_devices()
    for d in pr.devices: d.use=True
    for k in a[1:]:
        v=VAR[int(k)];log('==',v['name']);n,l,h=build(v);finish(v,n,l,h);preview(h,v['name'])
