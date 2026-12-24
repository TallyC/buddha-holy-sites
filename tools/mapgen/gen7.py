# 七站寺區與周邊：由 OpenStreetMap 原始資料畫出（公尺，x 向東，y 向南，原點＝各站中心）
import xml.etree.ElementTree as ET,glob,math,json,sys
sys.path.insert(0,'/home/user/mapgen')
from sites_cfg import CFG
TILES={'lumbini':['lumbini','tilaurakot']}
def lab(x,y,t,cls,size,anchor='middle',dy=0): return f'<text class="lb {cls}" data-s="{size}" x="{x}" y="{y}" dy="{round(dy/size,3)}em" text-anchor="{anchor}">{t}</text>'
def dp(pts,tol):
    if len(pts)<3: return pts
    (ax,ay),(bx,by)=pts[0],pts[-1];dx,dy=bx-ax,by-ay;L=math.hypot(dx,dy)
    i,dm=0,-1
    for k in range(1,len(pts)-1):
        qx,qy=pts[k];d=abs(dy*(qx-ax)-dx*(qy-ay))/L if L>1e-9 else math.hypot(qx-ax,qy-ay)
        if d>dm: i,dm=k,d
    if dm>tol: return dp(pts[:i+1],tol)[:-1]+dp(pts[i:],tol)
    return [pts[0],pts[-1]]
def load(dirs):
    N={};W={};R=[]
    for d in dirs:
        for f in glob.glob(f'/home/user/osm7/{d}/*.osm'):
            r=ET.parse(f).getroot()
            for n in r.iter('node'): N[n.get('id')]=(float(n.get('lat')),float(n.get('lon')),{x.get('k'):x.get('v') for x in n.iter('tag')})
            for w in r.iter('way'): W[w.get('id')]=([x.get('ref') for x in w.iter('nd')],{x.get('k'):x.get('v') for x in w.iter('tag')})
            for rl in r.iter('relation'): R.append(({x.get('k'):x.get('v') for x in rl.iter('tag')},[(m.get('type'),m.get('ref'),m.get('role')) for m in rl.iter('member')]))
    return N,W,R
def build(k):
    cf=CFG[k];la0,lo0=cf['c'];R=cf['R']
    MX=111320*math.cos(math.radians(la0));MY=110574
    g2m=lambda la,lo:(round((lo-lo0)*MX,1),round(-(la-la0)*MY,1))
    N,W,RL=load(TILES.get(k,[k]))
    centres=[(0,0,R*1.15)]
    pts={i:(g2m(v[0],v[1]) if v else None) for i,v in cf['pts'].items()}
    for i,v in cf['pts'].items():
        if v and math.hypot(*g2m(v[0],v[1]))>R: centres.append((*g2m(v[0],v[1]),700))
    inside=lambda p:any(math.hypot(p[0]-a,p[1]-b)<r for a,b,r in centres)
    L={x:[] for x in 'town farm green wood water river flow arch wall major minor path rail bld peak'.split()}
    def geom(refs): return [g2m(N[r][0],N[r][1]) for r in refs if r in N]
    def add(cat,ps,tol,close=False):
        if len(ps)<2 or not any(inside(p) for p in ps): return
        ps=dp(ps,tol)
        if close and len(ps)<4: return
        L[cat].append(ps)
    wallgeom=[]
    for wid,(refs,t) in W.items():
        ps=geom(refs)
        if len(ps)<2: continue
        hw=t.get('highway');lu=t.get('landuse');nat=t.get('natural');closed=refs[0]==refs[-1]
        if cf.get('wall') and t.get('name')==cf.get('wall'): wallgeom+=ps;add('wall',ps,1.5);continue
        if 'building' in t and closed: add('bld',ps,.8,True)
        elif nat=='water' or lu in('basin','reservoir') or t.get('water'):
            if closed: add('water',ps,1.5,True)
        elif t.get('waterway') in('river','stream','canal','drain','ditch'):
            add('river' if t['waterway'] in('river','canal') else 'flow',ps,3)
        elif t.get('waterway')=='riverbank' and closed: add('water',ps,3,True)
        elif lu in('residential','commercial','retail','religious') and closed: add('town',ps,4,True)
        elif lu in('farmland','orchard','meadow') and closed: add('farm',ps,6,True)
        elif (t.get('leisure') in('park','garden') or lu in('grass','recreation_ground','village_green')) and closed: add('green',ps,2,True)
        elif (nat in('wood','scrub','grassland') or lu=='forest') and closed: add('wood',ps,5,True)
        elif nat in('ridge','cliff'): add('wall',ps,3)
        elif t.get('barrier')=='wall' or t.get('historic')=='citywalls': add('wall',ps,1)
        if t.get('historic')=='archaeological_site' and closed: add('arch',ps,1.5,True)
        if hw in('motorway','trunk','primary','secondary','tertiary'): add('major',ps,3)
        elif hw in('residential','unclassified','service','living_street','pedestrian','road'): add('minor',ps,2)
        elif hw in('footway','path','track','steps','cycleway','bridleway'): add('path',ps,2)
        if t.get('railway')=='rail': add('rail',ps,4)
    for t,mem in RL:
        if t.get('type')!='multipolygon': continue
        cat='water' if t.get('natural')=='water' or t.get('water') else 'wood' if t.get('natural') in('wood','scrub') or t.get('landuse')=='forest' else None
        if not cat: continue
        segs=[geom(W[r][0]) for ty,r,ro in mem if ty=='way' and ro=='outer' and r in W]
        segs=[s for s in segs if len(s)>1]
        while segs:
            cur=segs.pop(0);ch=True
            while ch and cur[0]!=cur[-1]:
                ch=False
                for i,s in enumerate(segs):
                    if s[0]==cur[-1]: cur+=s[1:];segs.pop(i);ch=True;break
                    if s[-1]==cur[-1]: cur+=s[::-1][1:];segs.pop(i);ch=True;break
            if cur[0]==cur[-1]: add(cat,cur,5,True)
    for nid,(a,b,t) in N.items():
        if t.get('natural')=='peak': p=g2m(a,b);inside(p) and L['peak'].append(p)
    if cf.get('wall') and pts.get(7) is None and wallgeom:
        mx=sum(p[0] for p in wallgeom)/len(wallgeom);my=sum(p[1] for p in wallgeom)/len(wallgeom)
        best=min(wallgeom,key=lambda p:math.hypot(p[0]-mx,p[1]-my));pts[7]=best
        cf['pts'][7]=(None,None,OSM_WALL,0)
    def d(ps,close=False): return 'M'+' L'.join(f'{x:g} {y:g}' for x,y in ps)+(' Z' if close else '')
    S=[]
    xs=[p[0] for c in L.values() for ps in c for p in (ps if isinstance(ps,list) else [ps])]
    ys=[p[1] for c in L.values() for ps in c for p in (ps if isinstance(ps,list) else [ps])]
    pad=300;S.append(f'<rect class="s-ground" x="{min(xs)-pad:g}" y="{min(ys)-pad:g}" width="{max(xs)-min(xs)+2*pad:g}" height="{max(ys)-min(ys)+2*pad:g}"/>')
    for cat,cls,close in [('town','s-town',1),('wood','s-wood',1),('green','s-green',1),('arch','s-arch',1),('water','s-water',1),('river','s-river',0),('flow','s-flow',0),('rail','s-rail',0),('major','s-major',0),('minor','s-minor',0),('path','s-path',0),('wall','s-wall',0),('bld','s-bld',1)]:
        if not L[cat]: continue
        S.append(f'<path class="{cls}" d="{" ".join(d(ps,close) for ps in L[cat])}"/>')
    for x,y in L['peak']: S.append(f'<path class="s-peak" d="M{x:g} {y-14:g} L{x+12:g} {y+7:g} L{x-12:g} {y+7:g} Z"/>')
    for la,lo,t in cf['labels']:
        x,y=g2m(la,lo);S.append(lab(x,y,t,'cl s7',11))
    approx={i for i,v in cf['pts'].items() if v and v[3]}
    for i in sorted(p for p in pts if pts[p]):
        x,y=pts[i];cls='pt ap' if i in approx else 'pt'
        S.append(f'<g class="{cls}" data-id="{i}" transform="translate({x:g} {y:g})"><circle class="ph" r="1"/><circle class="pc" r="1"/><text class="pn" text-anchor="middle" dy=".36em">{i}</text></g>')
    near=[pts[i] for i in pts if pts[i] and math.hypot(*pts[i])<=R]
    ex=[min(p[0] for p in near),min(p[1] for p in near),max(p[0] for p in near),max(p[1] for p in near)]
    src={str(i):v[2] for i,v in cf['pts'].items() if v}
    for i,v in cf['pts'].items():
        if v is None: src[str(i)]=None
    nkb=sum(len(s) for s in S)//1024
    return dict(c=cf['c'],svg='\n'.join(S),ext=[round(e/1000,4) for e in ex],approx=sorted(approx),src=src,none=sorted(i for i in pts if not pts[i])),nkb
OSM_WALL='依 OpenStreetMap（Cyclopean Wall，舊王舍城的巨石城牆），點放在城牆中段。'
if __name__=='__main__':
    out={}
    for k in CFG:
        s,kb=build(k);out[k]=s;print(k,kb,'KB',s['ext'],'approx',s['approx'],'none',s['none'],flush=True)
    json.dump(out,open('/home/user/mapgen/sites7.json','w'),ensure_ascii=False)
