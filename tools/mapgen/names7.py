import xml.etree.ElementTree as ET,glob,sys,math
k=sys.argv[1]
N={};out=[]
for f in sorted(glob.glob(k+'/*.osm')):
    r=ET.parse(f).getroot()
    for n in r.iter('node'): N[n.get('id')]=(float(n.get('lat')),float(n.get('lon')))
    for e in list(r.iter('node'))+list(r.iter('way'))+list(r.iter('relation')):
        t={x.get('k'):x.get('v') for x in e.iter('tag')}
        nm=t.get('name') or t.get('name:en')
        if not nm: continue
        if any(x in t for x in('historic','tourism','amenity','religion','building','natural','water','waterway','leisure','heritage','archaeological_site')) or 'place' in t:
            out.append((e.tag,e.get('id'),nm,{x:t[x] for x in t if x in('historic','tourism','amenity','religion','natural','water','waterway','building','place','heritage','site_type')},e))
seen=set()
for tg,i,nm,t,e in out:
    if (tg,i) in seen: continue
    seen.add((tg,i))
    if tg=='node': c=N[i]
    elif tg=='way':
        ps=[N[x.get('ref')] for x in e.iter('nd') if x.get('ref') in N]
        c=(sum(p[0] for p in ps)/len(ps),sum(p[1] for p in ps)/len(ps)) if ps else None
    else: c=None
    if c and t.get('amenity') in('school','bank','atm','fuel','hospital','restaurant','cafe','police','college','pharmacy','clinic','post_office','toilets','parking','marketplace'): continue
    if t.get('tourism') in ('hotel','guest_house','hostel'): continue
    print(tg[0],i,repr(nm)[:50],t,'%.6f,%.6f'%c if c else '')
