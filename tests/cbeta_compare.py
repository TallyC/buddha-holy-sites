import json,re,sqlite3,difflib,bisect,sys
db=sys.argv[1]
W={}
for w in ['T01n0001','T01n0026','T02n0099','T12n0365','T22n1428','T24n1450','T32n1685','T51n2085','T51n2087']:
    d=json.load(open(f'cb_{w}.json'));t=d['text']
    # strip whitespace, map positions to lb
    keep=[];pos=[];lbpos=[m[0] for m in d['marks']];lbn=[m[1] for m in d['marks']]
    for i,ch in enumerate(t):
        if not ch.isspace(): keep.append(ch);pos.append(i)
    W[w]=(''.join(keep),pos,lbpos,lbn)
PUN=re.compile(r'[，。、；：「」『』？！（）()\.\s·．—…]')
def strip(s):
    out=[];idx=[]
    for i,ch in enumerate(s):
        if not PUN.match(ch): out.append(ch);idx.append(i)
    return ''.join(out),idx
SW={w:strip(v[0]) for w,v in W.items()}
def lb(w,i):
    t,pos,lbpos,lbn=W[w];p=pos[min(i,len(pos)-1)];k=bisect.bisect_right(lbpos,p)-1;return lbn[k] if k>=0 else '?'
c=sqlite3.connect(db)
works={r[0]:[] for r in c.execute('select id from passages')}
for pid,src in c.execute('select passage,source from passage_sources'): works[pid].append(src)
for pid,src in c.execute('select id,source from passages'):
    if src and src not in works[pid]: works[pid].append(src)
res=[];ok=0;bad=0
for pid,sort,head,text in c.execute('select passage,sort,head,text from passage_lines order by passage,sort'):
    cands=['T'+re.sub(r'^T','',x) for x in works[pid]]
    cands=[{'T0001':'T01n0001','T0026':'T01n0026','T0099':'T02n0099','T0365':'T12n0365','T1428':'T22n1428','T1450':'T24n1450','T1685':'T32n1685','T2085':'T51n2085','T2087':'T51n2087'}[x] for x in cands]
    for x in ['T51n2087','T51n2085','T01n0001']:
        if x not in cands: cands.append(x)
    pieces=[p for p in re.split(r'……|…|⋯⋯',re.sub(r'\s','',text)) if p.strip('，。、；：「」')]
    for pc in pieces:
        found=False
        for w in cands:
            i=W[w][0].find(pc)
            if i>=0: ok+=1;found=True;res.append((pid,sort,'OK',w,lb(w,i),''));break
        if found: continue
        # locate by stripped text
        sp,_=strip(pc);best=None
        for w in cands:
            st,sidx=SW[w]
            key=sp[:12]
            j=st.find(key)
            if j<0 and len(sp)>24: j=st.find(sp[-12:]); j = j-(len(sp)-12) if j>=0 else -1
            if j>=0:
                seg_start=sidx[max(j,0)]; seg_end=sidx[min(j+len(sp)-1,len(sidx)-1)]+1
                cb=W[w][0][seg_start:seg_end+2]
                best=(w,seg_start,cb);break
        if not best:
            # fuzzy over windows of each candidate
            for w in cands[:3]:
                st,sidx=SW[w];m=difflib.SequenceMatcher(None,st,sp,autojunk=False).find_longest_match(0,len(st),0,len(sp))
                if m.size>=8:
                    j=m.a-m.b;j=max(j,0);seg_start=sidx[j];seg_end=sidx[min(j+len(sp)+5,len(sidx)-1)]
                    best=(w,seg_start,W[w][0][seg_start:seg_end]);break
        bad+=1
        if best:
            w,i0,cb=best
            sm=difflib.SequenceMatcher(None,cb,pc,autojunk=False)
            d=[(op,cb[a1:a2],pc[b1:b2]) for op,a1,a2,b1,b2 in sm.get_opcodes() if op!='equal']
            res.append((pid,sort,'DIFF',w,lb(w,i0),d))
        else: res.append((pid,sort,'NOTFOUND','','',pc[:40]))
json.dump(res,open('cbeta_result.json','w'),ensure_ascii=False,indent=0)
print('pieces ok',ok,'not exact',bad)
for r in res:
    if r[2]!='OK': print(r[0],r[1],r[2],r[3],r[4],str(r[5])[:400])
