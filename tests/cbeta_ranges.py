import json,re,sqlite3,bisect,sys
c=sqlite3.connect(sys.argv[1])
MAP={'T0001':'T01n0001','T0026':'T01n0026','T0099':'T02n0099','T0365':'T12n0365','T1428':'T22n1428','T1450':'T24n1450','T2085':'T51n2085','T2087':'T51n2087'}
W={}
for w in MAP.values():
    d=json.load(open(f'cb_{w}.json'));t=d['text'];keep=[];pos=[]
    for i,ch in enumerate(t):
        if not ch.isspace(): keep.append(ch);pos.append(i)
    W[w]=(''.join(keep),pos,[m[0] for m in d['marks']],[m[1] for m in d['marks']])
def lb(w,i):
    t,pos,lp,ln=W[w];k=bisect.bisect_right(lp,pos[i])-1;return ln[k]
def find(pc,ws):
    pc2=pc.replace('（','(').replace('）',')')
    for w in ws:
        i=W[w][0].find(pc2)
        if i>=0: return w,lb(w,i),lb(w,i+len(pc2)-1)
    return None
for pid,src in c.execute('select id,source from passages order by id').fetchall():
    ws=[MAP[r[0]] for r in c.execute('select source from passage_sources where passage=?',(pid,))]
    out=[]
    for s,t in c.execute('select sort,text from passage_lines where passage=? order by sort',(pid,)).fetchall():
        for pc in [p for p in re.split(r'……|…',re.sub(r'\s','',t)) if len(p)>3]:
            r=find(pc.rstrip('」').lstrip('「'),ws)
            out.append(f'{s}:{r[0][-4:]}:{r[1]}-{r[2]}' if r else f'{s}:??')
    print(pid,' '.join(out))
