# 產生工具用的 atlas.js（地圖資料），底圖改成連到 img/bodhgaya/plan.jpg
import json,re,runpy,sys
g=runpy.run_path('/home/user/mapgen/gen.py')
W,S=g['W'],g['S']
site='\n'.join(S)
site=re.sub(r'href="data:image/jpeg;base64,[^"]+"','href="img/bodhgaya/plan.jpg"',site)
st=[dict(k=k,x=g['P'](la,lo)[0],y=g['P'](la,lo)[1]) for k,n,ev,la,lo in g['ST']]
S7=json.load(open('/home/user/mapgen/sites7.json'))
for k,v in S7.items():
    v['bx'],v['by']=g['P'](*v['c']);v.pop('c');v.pop('none')
A=dict(sites=S7,world='\n'.join(W),site=site,bx=g['BX'],by=g['BY'],st=st,approx=sorted(g['approx']),src={str(k):v for k,v in g['SRC'].items()})
out=sys.argv[1]
open(out,'w',encoding='utf-8').write('/* 地圖資料（由 tests 外的產生程式做出，不要手改）。河流、國界、城市：Natural Earth（公有領域）；菩提伽耶寺區：依 Cunningham 1892 年實測圖描繪（公有領域）；菩提伽耶大塔中心、阿尼密沙塔、寶屋、目支鄰陀龍王池、今日正門、今日寺區範圍，寺區周邊的建築、圍牆、道路、步道、綠地，伽耶一帶的尼連禪河與帕古河河床、池塘、主要道路、鐵路、聚落，牧羊女塔、毘濕奴足跡寺、前正覺山；其他七站的寺區與周邊（建築、道路、水池、河流、林地、各點位置）：© OpenStreetMap contributors，ODbL 1.0（openstreetmap.org/copyright）。 */\nwindow.ATLAS='+json.dumps(A,ensure_ascii=False)+';\n')
print(len(open(out).read()))
