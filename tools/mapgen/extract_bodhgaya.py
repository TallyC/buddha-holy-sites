import xml.etree.ElementTree as ET,glob,json,math
N={};W={};R=[]
for f in glob.glob('t_*.osm')+['site.osm']:
    r=ET.parse(f).getroot()
    for n in r.iter('node'): N[n.get('id')]=(float(n.get('lat')),float(n.get('lon')))
    for w in r.iter('way'):
        W[w.get('id')]=( [nd.get('ref') for nd in w.iter('nd')], {x.get('k'):x.get('v') for x in w.iter('tag')})
    for rel in r.iter('relation'):
        R.append(({x.get('k'):x.get('v') for x in rel.iter('tag')},[(m.get('type'),m.get('ref'),m.get('role')) for m in rel.iter('member')]))
print(len(N),len(W),len(R))
from collections import Counter
c=Counter()
for refs,t in W.values():
    for k in ('highway','waterway','natural','water','landuse','railway','building','barrier','leisure'):
        if k in t: c[k+'='+(t[k] if k!='building' else 'x')]+=1
print(c.most_common(60))
rc=Counter((t.get('type'),t.get('natural'),t.get('water'),t.get('waterway'),t.get('landuse')) for t,m in R)
print(rc.most_common(20))

T0=(24.695925,84.99137);MX=111320*math.cos(math.radians(T0[0]));MY=110574
def xy(p): return ((p[1]-T0[1])*MX,-(p[0]-T0[0])*MY)
def dp(pts,tol):
    if len(pts)<3: return pts
    a,b=xy(pts[0]),xy(pts[-1]);dx,dy=b[0]-a[0],b[1]-a[1];L=math.hypot(dx,dy) or 1e-9
    i,dm=0,0
    for k in range(1,len(pts)-1):
        q=xy(pts[k]);d=abs(dy*(q[0]-a[0])-dx*(q[1]-a[1]))/L if L>1e-6 else math.hypot(q[0]-a[0],q[1]-a[1])
        if d>dm: i,dm=k,d
    if dm>tol: return dp(pts[:i+1],tol)[:-1]+dp(pts[i:],tol)
    return [pts[0],pts[-1]]
def geom(refs): return [N[r] for r in refs if r in N]
def rings(ways):
    segs=[geom(W[w][0]) for w in ways if w in W];out=[]
    segs=[s for s in segs if len(s)>1]
    while segs:
        cur=segs.pop(0)
        changed=True
        while changed and cur[0]!=cur[-1]:
            changed=False
            for i,s in enumerate(segs):
                if s[0]==cur[-1]: cur+=s[1:];segs.pop(i);changed=True;break
                if s[-1]==cur[-1]: cur+=s[::-1][1:];segs.pop(i);changed=True;break
        out.append(cur)
    return out
rnd=lambda pts:[[round(a,6),round(b,6)] for a,b in pts]
mid={'river':[],'water':[],'road':[],'rail':[],'town':[],'rock':[]}
site={'bld':[],'wall':[],'road':[],'path':[],'water':[],'green':[]}
def near(pts,r):
    return any(math.hypot(*xy(p))<r for p in pts)
for wid,(refs,t) in W.items():
    g=geom(refs)
    if len(g)<2: continue
    hw=t.get('highway')
    if t.get('water')=='river' or t.get('waterway')=='riverbank': mid['river'].append(rnd(dp(g,8)))
    elif t.get('natural')=='water' and len(g)>3: mid['water'].append(rnd(dp(g,8)))
    if hw in('trunk','primary','secondary','tertiary'): mid['road'].append([hw[0]]+rnd(dp(g,10)))
    if t.get('railway')=='rail': mid['rail'].append(rnd(dp(g,10)))
    if t.get('landuse') in('residential','commercial'): mid['town'].append(rnd(dp(g,15)))
    if t.get('natural') in('bare_rock','ridge','scree'): mid['rock'].append(rnd(dp(g,10)))
    if near(g,330):
        if 'building' in t: site['bld'].append(rnd(dp(g,.3)))
        elif t.get('barrier')=='wall': site['wall'].append(rnd(dp(g,.3)))
        elif hw in('residential','service','tertiary','unclassified','living_street','pedestrian'): site['road'].append(rnd(dp(g,.5)))
        elif hw in('path','footway','steps','track'): site['path'].append(rnd(dp(g,.5)))
        if t.get('natural')=='water': site['water'].append(rnd(dp(g,.3)))
        if t.get('leisure')=='park' or t.get('landuse')=='grass': site['green'].append(rnd(dp(g,.5)))
for t,m in R:
    if t.get('type')=='multipolygon' and t.get('water')=='river':
        for ring in rings([ref for ty,ref,ro in m if ty=='way' and ro=='outer']): mid['river'].append(rnd(dp(ring,8)))
for k,v in mid.items(): print('mid',k,len(v),sum(len(x) for x in v))
for k,v in site.items(): print('site',k,len(v),sum(len(x) for x in v))
json.dump({'mid':mid,'site':site},open('/home/user/mapgen/osm_layers.json','w'))
import os;print(os.path.getsize('/home/user/mapgen/osm_layers.json'))
