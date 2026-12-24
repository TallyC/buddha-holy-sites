# Bodh Gaya map sample: one continuous zoomable map (Natural Earth plain -> 1892 survey compound -> detail).
import json,math,base64,sqlite3,sys
sys.path.insert(0,'/home/user/mapgen')
from osm_data import *
NE=json.load(open('/home/user/mapgen/ne.json'))
LAT0,LON0=26.0,82.5
KX=111.320*math.cos(math.radians(LAT0));KY=110.574
def P(lat,lon): return (round((lon-LON0)*KX,3),round(-(lat-LAT0)*KY,3))
ST=[('lumbini','藍毘尼','誕生',27.4694,83.2755),('bodhgaya','菩提伽耶','成道',TEMPLE[0],TEMPLE[1]),('sarnath','鹿野苑','初轉法輪',25.3808,83.0244),
    ('rajgir','王舍城','弘化與僧團',25.0263,85.4210),('shravasti','舍衛城','祇園精舍',27.5165,82.0485),('sankasya','僧伽施','從忉利天降',27.3357,79.2724),
    ('vaishali','毘舍離','弘化',25.9918,85.1272),('kushinagar','拘尸那羅','涅槃',26.7406,83.8885)]
CITY={'Patna':'巴特那','Varanasi':'瓦拉納西','Gaya':'伽耶','Gorakhpur':'哥拉克浦','Lucknow':'勒克瑙','Kanpur':'坎普爾','Allahabad':'普拉亞格拉吉','Kathmandu':'加德滿都','Muzaffarpur':'穆扎法爾布爾'}
RIV={'Ganges':'恆河','Ghäghara':'格格拉河','Gandak':'甘達克河','Son':'宋河','Yamuna':'亞穆納河','Sapt':'','Betwa':'','Chambal':''}
BX,BY=P(*TEMPLE)   # temple centre in km (OpenStreetMap way 314531108)
# OSM lat/lon -> metres from the temple centre (x east, y south)
MX=111320*math.cos(math.radians(TEMPLE[0]));MY=110574
def g2m(la,lo): return (round((lo-TEMPLE[1])*MX,2),round(-(la-TEMPLE[0])*MY,2))
# 1892 survey (Cunningham Pl. XVIII): image px -> metres, origin = temple centre px (387,526), 100 ft = 198 px
K=0.3048*100/198
def m(px,py): return (round((px-387)*K,2),round((py-526)*K,2))
def rect(x1,y1,x2,y2): a=m(x1,y1);b=m(x2,y2);return a[0],a[1],round(b[0]-a[0],2),round(b[1]-a[1],2)
c=sqlite3.connect('/home/claude/buddha-holy-sites/data/pilgrim.db')
PTS={r[0]:dict(id=r[0],n=r[1],k=r[2],s=r[3]) for r in c.execute("select id,name,kick,summary from points where station='bodhgaya'")}
# point positions (metres). 1,2,3,5 from the survey; 4,6,7 approximate (not on the 1892 plan)
LAKEM=[g2m(*p) for p in LAKE]
lcx=round(sum(p[0] for p in LAKEM)/len(LAKEM),2);lcy=round(sum(p[1] for p in LAKEM)/len(LAKEM),2)
# 1、2、3、5 依 1892 年實測圖；4、6、7 依 OpenStreetMap
pos={1:m(410,526),2:m(314,524),3:m(300,522),5:m(388,437),4:g2m(*ANIMESHA),6:g2m(*RATANAGHARA),7:(lcx,lcy)}
approx=set()
SRC={1:'位置依 1892 年 Cunningham 實測圖。',2:'位置依 1892 年 Cunningham 實測圖。',3:'位置依 1892 年 Cunningham 實測圖。',5:'位置依 1892 年 Cunningham 實測圖。',
 4:'位置依 OpenStreetMap（阿尼密沙塔 Animesha Lochana Chaitya 的建物）；印度文化部與 UNESCO 文件說它在中央步道北側的高地上。',
 7:'位置與池的輪廓依 OpenStreetMap（Muchalinda Sarovar）；UNESCO 文件說蓮花池在圍牆外南側。',
 6:'位置依 OpenStreetMap（Ratanaghara），和寺方網站說的「大塔西北」一致；UNESCO 文件與印度文化部則寫在東北、靠近圍牆，說法不同。'}
img=base64.b64encode(open('/home/claude/buddha-holy-sites/img/bodhgaya/plan.jpg','rb').read()).decode()
IW,IH=778,960
def path(pts,close=False): return 'M'+' L'.join(f'{x} {y}' for x,y in pts)+(' Z' if close else '')
def lab(x,y,t,cls,size,anchor='middle',dy=0): return f'<text class="lb {cls}" data-s="{size}" x="{x}" y="{y}" dy="{round(dy/size,3)}em" text-anchor="{anchor}">{t}</text>'
W=[]  # world group (km)
# plain wash + Himalaya foothills band north of the Nepal border
W.append('<rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#plain)"/>')
border=sorted(NE['border'],key=len,reverse=True)
nep=[b for b in border if min(p[1] for p in b)<-120]
for b in nep:
    poly=b+[[b[-1][0],-420],[b[0][0],-420]]
    W.append(f'<path d="{path(poly,True)}" fill="url(#hills)" opacity=".9"/>')
for s in NE['states']: W.append(f'<path class="st" d="{path(s)}"/>')
for b in NE['border']: W.append(f'<path class="bd" d="{path(b)}"/>')
for r in sorted(NE['rivers'],key=lambda r:-r['r']):
    w={3:3.2,6:2.2,7:1.7,9:1.2}.get(r['r'],1.0)
    W.append(f'<path class="rv-b" style="--w:{w+1.6}" d="{path(r["p"])}"/><path class="rv" style="--w:{w}" d="{path(r["p"])}"/>')
# river labels at a mid point
seen=set()
for r in NE['rivers']:
    n=RIV.get(r['n'] or '','')
    if not n or n in seen or len(r['p'])<6: continue
    seen.add(n);x,y=r['p'][len(r['p'])//2];W.append(lab(x,y+9,n,'rl far',12))
W.append(lab(100,-292,'喜馬拉雅山麓・尼泊爾','hl far',13))
for ci in [c for c in NE['cities'] if c['n']!='Gaya']:
    W.append(f'<circle class="ct" cx="{ci["x"]}" cy="{ci["y"]}" r="1.8"/>'+lab(ci['x'],ci['y'],CITY[ci['n']],'cl far',11,'start',-6))
# Gaya - Bodh Gaya (mid level): rivers and places from OpenStreetMap
g=[c for c in NE['cities'] if c['n']=='Gaya'][0]
OL=json.load(open('/home/user/mapgen/osm_layers.json'))
def pk(pts,close=False): return 'M'+' L'.join(f'{x} {y}' for x,y in (P(a,b) for a,b in pts))+(' Z' if close else '')
seen=set()
# 寺區 380 公尺內已有寺區層精細描繪，中層在這一圈內不再畫，免得兩層疊出重影
def far_parts(pts,r=380):
    out,cur=[],[]
    for p in pts:
        if math.hypot(*g2m(*p))<r:
            if len(cur)>1: out.append(cur)
            cur=[]
        else: cur.append(p)
    if len(cur)>1: out.append(cur)
    return out
def far_poly(pts,r=380): return all(math.hypot(*g2m(*p))>=r for p in pts)
for r in OL['mid']['town']:
    if not far_poly(r): continue
    W.append(f'<path class="o-town mid" d="{pk(r,True)}"/>')
for r in OL['mid']['rock']: W.append(f'<path class="o-rock mid" d="{pk(r,True)}"/>')
for r in OL['mid']['river']:
    k=tuple(map(tuple,r))
    if k in seen: continue
    seen.add(k);W.append(f'<path class="o-river mid" d="{pk(r,True)}"/>')
for r in OL['mid']['water']:
    if len(r)<5 or not far_poly(r): continue
    W.append(f'<path class="o-pond mid" d="{pk(r,True)}"/>')
for line in (NIRANJANA,PHALGU): W.append(f'<path class="o-flow mid" d="{pk(line)}"/>')
for r in OL['mid']['rail']: W.append(f'<path class="o-rail mid" d="{pk(r)}"/>')
for r in sorted(OL['mid']['road'],key=lambda x:x[0]!='t'):
    for part in far_parts(r[1:]): W.append(f'<path class="o-road o-{r[0]} mid" d="{pk(part)}"/>')
x,y=P(24.665,85.0035);W.append(lab(x-0.5,y,'尼連禪河（今 Niranjana／Lilajan 河）','rl mid',11,'end'))
x,y=P(24.80,85.019);W.append(lab(x+0.6,y,'帕古河（Phalgu）','rl mid',11,'start'))
for (la,lo),t,an,dx,dy in [(SUJATA,'牧羊女塔（Sujata，Bakraur 村）','start',0.3,4),(VISHNUPAD,'毘濕奴足跡寺','start',0.3,10),(DUNGESHWARI,'前正覺山','start',0.3,4)]:
    x,y=P(la,lo);W.append(f'<circle class="ct mid" cx="{x}" cy="{y}" r="1.8"/>'+lab(x+dx,y,t,'cl mid',10.5,an,dy))
gx,gy=P(*VISHNUPAD);dk=round(math.hypot(gx-BX,gy-BY))
W.append(f'<g class="gfar"><circle class="ct" cx="{gx}" cy="{gy}" r="1.8"/>'+lab(gx-0.4,gy,'伽耶','cl far',11,'end',-4)+'</g>')
W.append(lab(g['x']-1.0,g['y']-0.4,'伽耶市區','cl mid',11,'end'))
W.append(f'<path class="gl m1" d="M{gx} {gy} L{BX} {BY}"/>'+lab((gx+BX)/2-0.6,(gy+BY)/2,f'直線約 {dk} 公里','ml m1',11,'end'))
# stations: label side per station so neighbours don't collide on a phone
SIDE={'lumbini':'n','shravasti':'n','sankasya':'n','kushinagar':'e','sarnath':'w','bodhgaya':'w','rajgir':'e','vaishali':'e'}
def slab(k,x,y,n,ev):
    sd=SIDE[k]
    if sd=='n': return lab(x,y,n,'sl',14,'middle',-15)+lab(x,y,ev,'se',10.5,'middle',22)
    an,dx='start' if sd=='e' else 'end',(1.15 if sd=='e' else -1.15)
    t1=f'<text class="lb sl" data-s="14" x="{x}" y="{y}" dx="{dx/1.0}em" dy=".1em" text-anchor="{an}">{n}</text>'
    t2=f'<text class="lb se" data-s="10.5" x="{x}" y="{y}" dx="{dx*14/10.5}em" dy="1.45em" text-anchor="{an}">{ev}</text>'
    return t1+t2
for i,(k,n,ev,la,lo) in enumerate(ST,1):
    x,y=P(la,lo)
    W.append(f'<g class="stn" data-k="{k}" data-x="{x}" data-y="{y}"><circle class="sh" cx="{x}" cy="{y}" r="7"/><text class="no lb" data-s="12" x="{x}" y="{y}" dy=".35em" text-anchor="middle">{i}</text>'
             + slab(k,x,y,n,ev)+'</g>')
# ---------- site group (metres, x east, y south) ----------
S=[]
ox,oy=m(0,0)
x,y,w,h=rect(40,168,688,876); S.append(f'<rect class="ground" x="{x}" y="{y}" width="{w}" height="{h}"/>'); S.append(f'<image class="survey" href="data:image/jpeg;base64,{img}" x="{ox}" y="{oy}" width="{round(IW*K,2)}" height="{round(IH*K,2)}"/>')
# compound ground and wall
x,y,w,h=rect(40,168,688,876)
S.append(f'<rect class="wall-o" x="{x}" y="{y}" width="{w}" height="{h}"/><rect class="wall-i" x="{x}" y="{y}" width="{w}" height="{h}"/>')
# gates and stairs
for g_ in [(497,100,577,168,'n'),(500,862,540,892,'s'),(0,470,45,590,'w')]:
    x,y,w,h=rect(*g_[:4]);S.append(f'<rect class="stairs" x="{x}" y="{y}" width="{w}" height="{h}"/>')
# temple enclosure: stone balustrade
x,y,w,h=rect(238,413,536,632)
S.append(f'<rect class="rail-bed" x="{x}" y="{y}" width="{w}" height="{h}"/><rect class="rail" x="{x+.6}" y="{y+.6}" width="{w-1.2}" height="{h-1.2}"/>')
# terrace and temple (stepped top view, light from north-west)
tiers=[(268,455,483,597,'#cdbb98'),(296,468,466,588,'#c2ad86'),(328,478,447,573,'#b49b72'),(338,487,437,564,'#a68b62'),(348,496,427,555,'#977c55'),(358,505,417,546,'#866d49'),(368,514,407,537,'#765f3f')]
x,y,w,h=rect(268,455,483,597);S.append(f'<rect class="shadow" x="{x+1.2}" y="{y+1.2}" width="{w}" height="{h}"/>')
for t in tiers:
    x,y,w,h=rect(*t[:4]);S.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{t[4]}" stroke="#4a3826" stroke-width=".18"/>')
cx,cy=m(387,526);S.append(f'<circle cx="{cx}" cy="{cy}" r="1.6" fill="#c9a24a" stroke="#4a3826" stroke-width=".2"/><circle cx="{cx}" cy="{cy}" r=".7" fill="#8a3b24"/>')
# four corner towers
for px,py in [(338,487),(437,487),(338,564),(437,564)]:
    a,b=m(px,py);S.append(f'<rect x="{a-2.2}" y="{b-2.2}" width="4.4" height="4.4" fill="#a68b62" stroke="#4a3826" stroke-width=".16"/><rect x="{a-1.2}" y="{b-1.2}" width="2.4" height="2.4" fill="#866d49"/>')
# east porch and entrance hall
x,y,w,h=rect(447,508,483,545);S.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#bfa67c" stroke="#4a3826" stroke-width=".18"/>')
x,y,w,h=rect(392,513,447,540);S.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#5c4630" opacity=".55"/>')
# cankama (Buddha's walk) with 18 lotus marks
x,y,w,h=rect(330,431,450,444);S.append(f'<rect class="walk" x="{x}" y="{y}" width="{w}" height="{h}"/>')
for i in range(18):
    lx=x+0.9+i*(w-1.8)/17;ly=y+h/2
    S.append(f'<g class="lotus d3" transform="translate({round(lx,2)} {round(ly,2)})"><circle r=".42"/><circle r=".2" class="lc"/></g>')
# small shrines A, stupa U, round structure G, Tara Devi, well Y, F
for r_ in [(488,425,528,465),(488,576,528,604)]:
    x,y,w,h=rect(*r_);S.append(f'<rect class="bld" x="{x}" y="{y}" width="{w}" height="{h}"/>')
x,y,w,h=rect(357,280,428,345);S.append(f'<rect class="bld" x="{x}" y="{y}" width="{w}" height="{h}"/>')
a,b=m(392,312);S.append(f'<circle class="stupa" cx="{a}" cy="{b}" r="{round(22*K,2)}"/><circle class="stupa2" cx="{a}" cy="{b}" r="{round(13*K,2)}"/><circle class="stupa3" cx="{a}" cy="{b}" r="{round(5*K,2)}"/>')
x,y,w,h=rect(232,722,370,876);S.append(f'<rect class="bld lt" x="{x}" y="{y}" width="{w}" height="{h}"/>')
a,b=m(300,795);S.append(f'<circle class="ring" cx="{a}" cy="{b}" r="{round(52*K,2)}"/>')
a,b=m(660,377);S.append(f'<rect class="bld" x="{a-5}" y="{b-4.5}" width="10" height="9" transform="rotate(-18 {a} {b})"/>')
a,b=m(721,590);S.append(f'<circle class="ring" cx="{a}" cy="{b}" r="{round(38*K,2)}"/><circle class="well" cx="{a}" cy="{b}" r="{round(16*K,2)}"/>')
x,y,w,h=rect(5,618,148,700);S.append(f'<rect class="bld" x="{x}" y="{y}" width="{w}" height="{h}"/>')
# votive stupa circles C1-C4
for px,py,r in [(148,243,22),(133,814,14),(620,223,13),(595,826,12)]:
    a,b=m(px,py);S.append(f'<circle class="stupa" cx="{a}" cy="{b}" r="{round(r*K,2)}"/><circle class="stupa2" cx="{a}" cy="{b}" r="{round(r*K*.5,2)}"/>')
# Bodhi tree: trunk, square stone railing, layered canopy (canopy drawn above the railing at the detail level)
tx,ty=m(300,522)
S.append(f'<rect class="trail" x="{tx-3.2}" y="{ty-3.2}" width="6.4" height="6.4"/>')
vx,vy=m(314,524);S.append(f'<rect class="vajra" x="{round(vx-1.2,2)}" y="{round(vy-.7,2)}" width="2.4" height="1.4"/><rect class="vajra2" x="{round(vx-.9,2)}" y="{round(vy-.45,2)}" width="1.8" height=".9"/>')
S.append(f'<g class="tree" transform="translate({tx} {ty})"><circle class="cs" r="11" cx="1" cy="1.2"/><circle class="c1" r="11"/><circle class="c2" r="8" cx="-2" cy="-2.5"/><circle class="c2" r="6.5" cx="3.5" cy="2"/><circle class="c3" r="4.5" cx="-3.5" cy="-4"/><circle class="c3" r="3.6" cx="4" cy="-3"/><circle class="c3" r="3.2" cx="-1" cy="4.5"/><circle class="trunk" r=".9"/></g>')
# modern features, position approximate (not on the 1892 plan)
lk='M'+' L'.join(f'{x} {y}' for x,y in LAKEM)+' Z'
S.append(f'<path class="lake" d="{lk}"/><path class="lake2" d="{lk}" transform="translate({lcx} {lcy}) scale(.82) translate({-lcx} {-lcy})"/>')
cm='M'+' L'.join(f'{x} {y}' for x,y in (g2m(*p) for p in COMPLEX))+' Z'
def inwall(pts): return all(-53.4<=x<=46.4 and -55.1<=y<=53.9 for x,y in pts)
def mk(pts,close=False): return 'M'+' L'.join(f'{x} {y}' for x,y in pts)+(' Z' if close else '')
base=[]
for k,cls,close in [('green','o-green',True),('road','o-sroad',False),('path','o-path',False),('wall','o-wall',False),('bld','o-bld',True)]:
    for r in OL['site'][k]:
        pts=[g2m(a,b) for a,b in r]
        if inwall(pts): continue
        base.append(f'<path class="{cls}" d="{mk(pts,close)}"/>')
S[1:1]=base+[f'<path class="modern" d="{cm}"/>']
ab=ANIMESHA_BOX;a1=g2m(ab[1],ab[2]);a2=g2m(ab[0],ab[3])
S.append(f'<rect class="bld" x="{a1[0]}" y="{a1[1]}" width="{round(a2[0]-a1[0],2)}" height="{round(a2[1]-a1[1],2)}"/>')
gx,gy=g2m(*GATE);S.append(lab(gx,gy-3,'今日正門','t3',10,'end'))
# labels (site)
SL=[(m(387,600),'摩訶菩提大塔','t2',13),(m(392,284),'塔 U','t3',10),(m(300,795),'圓形遺構 G','t3',10),(m(660,392),'多羅菩薩祠','t3',10),(m(721,640),'井','t3',10),
    (m(390,426),'經行處・十八蓮花','t3',10),(m(560,160),'北門・往大僧院','t3',10),(m(520,905),'南門','t3',10)]
for (x,y),t,cl,sz in SL: S.append(lab(x,y,t,cl,sz))
S.append(lab(lcx,max(p[1] for p in LAKEM)+9,'目支鄰陀龍王池','t2',12))
x,y=pos[4];S.append(lab(x,y-8,'阿尼密沙塔','t3',10))
x,y=(min(p[0] for p in (g2m(*q) for q in COMPLEX)),max(p[1] for p in (g2m(*q) for q in COMPLEX)));S.append(lab(x+4,y-4,'今日寺區範圍（虛線）','t3',10,'start'))
tx2,ty2=m(300,522);S.append(lab(tx2-12.5,ty2,'菩提樹','t2 d3',12,'end'))
S.append(lab(vx,vy+2.6,'金剛座','t3 d3',10))
# draw the Bodhi tree under the temple so the temple outline stays readable
ti=next(i for i,e in enumerate(S) if e.startswith('<g class="tree"'));si=next(i for i,e in enumerate(S) if e.startswith('<rect class="shadow"'))
S.insert(si,S.pop(ti))
# points
for i in sorted(pos):
    x,y=pos[i];cls='pt ap' if i in approx else 'pt'
    S.append(f'<g class="{cls}" data-id="{i}" transform="translate({x} {y})"><circle class="ph" r="1"/><circle class="pc" r="1"/><text class="pn" text-anchor="middle" dy=".36em">{i}</text></g>')
data=dict(st=[dict(k=k,n=n,ev=ev,x=P(la,lo)[0],y=P(la,lo)[1]) for k,n,ev,la,lo in ST],bx=BX,by=BY,pts=PTS,approx=sorted(approx),src=SRC)
html=open('/home/user/mapgen/tpl.html',encoding='utf-8').read()
html=html.replace('%%WORLD%%','\n'.join(W)).replace('%%SITE%%','\n'.join(S)).replace('%%DATA%%',json.dumps(data,ensure_ascii=False))
open('/home/user/mapgen/out/index.html','w',encoding='utf-8').write(html)
print(len(html))
