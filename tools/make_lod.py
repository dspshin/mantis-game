# 멀리 있는 사람용 가벼운 모델: Blender -b -P tools/make_lod.py -- [삼각형 수]  (assets/man_*.bin → man_*_l.bin)
import bpy,numpy as np,struct,sys,os
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets');T=int(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else 2200
for k in 'abcde':
    b=open(f'{A}/man_{k}.bin','rb').read();n,ni=struct.unpack('<II',b[:8]);p=8;R=[]
    for c in(3,3,4,2,4,4): R.append(np.frombuffer(b,'<f4',n*c,p).reshape(n,c));p+=n*c*4
    P,_,_,UV,SI,SW=R;I=np.frombuffer(b,'<u2',ni,p).astype(int)
    _,f,inv=np.unique(np.round(P*20000),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();W=inv[I].reshape(-1,3);ok=(W[:,0]!=W[:,1])&(W[:,1]!=W[:,2])&(W[:,0]!=W[:,2])
    bpy.ops.wm.read_factory_settings(use_empty=True);me=bpy.data.meshes.new('m');V=P[f];me.from_pydata(V[:,[0,2,1]]*np.array([1,-1,1]),[],W[ok].tolist());lp=I.reshape(-1,3)[ok].ravel()
    assert len(me.polygons)==ok.sum();me.uv_layers.new(name='u').data.foreach_set('uv',UV[lp].astype('f').ravel());o=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
    nb=int(SI.max())+1;gs=[o.vertex_groups.new(name=str(i)) for i in range(nb)]
    for i,v in enumerate(f):
        for a in range(4):
            if SW[v,a]>0: gs[int(SI[v,a])].add([i],float(SW[v,a]),'ADD')
    for q in me.polygons:q.use_smooth=True
    m=o.modifiers.new('d','DECIMATE');m.ratio=T/len(me.polygons);bpy.ops.object.modifier_apply(modifier='d');me=o.data
    m=o.modifiers.new('t','TRIANGULATE');bpy.ops.object.modifier_apply(modifier='t');me=o.data;me.calc_tangents();nv=len(me.vertices);nl=len(me.loops)
    LW=np.zeros((nv,nb))
    for v in me.vertices:
        for g in v.groups: LW[v.index,g.group]=g.weight
    si=np.argsort(-LW,1)[:,:4];sw=np.take_along_axis(LW,si,1);sw/=np.maximum(sw.sum(1,keepdims=True),1e-6)
    def get(c,a,z):
        x=np.empty(nl*z,np.float32);c.foreach_get(a,x);return x.reshape(-1,z)
    vi=np.empty(nl,np.int32);me.loops.foreach_get('vertex_index',vi);uv=get(me.uv_layers.active.data,'uv',2);no=get(me.loops,'normal',3);ta=get(me.loops,'tangent',3);bs=get(me.loops,'bitangent_sign',1)
    cv=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1);no,ta=cv(no),cv(ta);vp=np.empty(nv*3,np.float32);me.vertices.foreach_get('co',vp);vp=cv(vp.reshape(-1,3))
    key=np.concatenate([vi[:,None],np.round(uv*4096),np.round(no*32),bs],1);_,fi,iv=np.unique(key,axis=0,return_index=True,return_inverse=True);ix=iv.ravel().astype('<u2')
    L=[vp[vi[fi]],no[fi],np.concatenate([ta[fi],bs[fi]],1),uv[fi],si[vi[fi]],sw[vi[fi]]]
    with open(f'{A}/man_{k}_l.bin','wb') as h: h.write(struct.pack('<II',len(fi),len(ix)));[h.write(x.astype('<f4').tobytes()) for x in L];h.write(ix.tobytes())
    print('LOD',k,ni//3,'->',len(ix)//3,'tris',len(fi),'verts')
