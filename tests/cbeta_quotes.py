# 法義主題的引句逐字對 CBETA（標點、空白不計；「……」表示中間省略）
# 用法：在放 cb_*.json 的資料夾執行  python3 cbeta_quotes.py ../data/pilgrim.db
import json,re,sqlite3,sys,glob
PUN=re.compile(r'[，。、；：「」『』？！（）()\.\s·．—…]')
T={}
for f in glob.glob('cb_T*.json'):
    T[f[3:-5]]=PUN.sub('',json.load(open(f))['text'])
c=sqlite3.connect(sys.argv[1]);bad=0
for st,q,cite in c.execute('select station,quote,quote_cite from themes where quote is not null'):
    m=re.search(r'T(\d\d), p(\d{4})',cite or '')
    vol=m and m.group(1)
    for piece in re.split(r'……',q):
        p=PUN.sub('',piece)
        hit=[k for k,v in T.items() if p in v and (not vol or k.startswith('T'+vol))]
        print('OK ' if hit else 'BAD',st,piece[:24],hit[:1])
        bad+=not hit
for st,head,text in c.execute('select station,head,text from theme_points'):
    for m in re.finditer(r'「([^」]{8,})」',text):
        p=PUN.sub('',m.group(1));hit=[k for k,v in T.items() if p in v]
        print('ok ' if hit else 'BAD',st,head,m.group(1)[:20],hit[:1]);bad+=not hit
print('BAD',bad);sys.exit(1 if bad else 0)
