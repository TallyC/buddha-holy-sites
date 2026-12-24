import xml.etree.ElementTree as ET,glob,sys,math
k,la,lo,R=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4])
N={};W=[]
for f in glob.glob(k+'/*.osm'):
    r=ET.parse(f).getroot()
    for n in r.iter('node'):
        N[n.get('id')]=(float(n.get('lat')),float(n.get('lon')))
        t={x.get('k'):x.get('v') for x in n.iter('tag')}
        if t: W.append(('n',n.get('id'),t,[n.get('id')]))
    for w in r.iter('way'):
        t={x.get('k'):x.get('v') for x in w.iter('tag')}
        W.append(('w',w.get('id'),t,[x.get('ref') for x in w.iter('nd')]))
MX=111320*math.cos(math.radians(la));MY=110574
seen=set()
for tg,i,t,refs in W:
    if (tg,i) in seen: continue
    seen.add((tg,i))
    ps=[N[x] for x in refs if x in N]
    if not ps: continue
    c=(sum(p[0] for p in ps)/len(ps),sum(p[1] for p in ps)/len(ps))
    e=(c[1]-lo)*MX;n=(c[0]-la)*MY
    if math.hypot(e,n)>R: continue
    if set(t)<={'highway','surface','oneway','lanes','created_by','source'}: continue
    print(tg,i,'E%+.0f N%+.0f'%(e,n),len(ps),{a:b for a,b in t.items() if a not in('source','created_by')})
