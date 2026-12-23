# Extract CBETA P5 XML to plain text with line markers; used to verify passages.
import sys,re,json
from lxml import etree
NS={'t':'http://www.tei-c.org/ns/1.0','cb':'http://www.cbeta.org/ns/1.0'}
T='{http://www.tei-c.org/ns/1.0}';CB='{http://www.cbeta.org/ns/1.0}'
def gaiji(root):
    m={}
    for ch in root.iter(T+'char'):
        cid=ch.get('{http://www.w3.org/XML/1998/namespace}id')
        val=None
        for mp in ch.iter(T+'mapping'):
            if mp.get('type')=='unicode': val=mp.text and chr(int(mp.text.replace('U+',''),16))
        if not val:
            for mp in ch.iter(T+'mapping'):
                if mp.get('type')=='normal_unicode': val=mp.text and chr(int(mp.text.replace('U+',''),16))
        if not val:
            for cn in ch.iter(T+'charProp'):
                pass
            for v in ch.iter(T+'value'):
                if v.text: val=v.text;break
        m['#'+cid]=val or '〓'
    return m
def extract(path):
    root=etree.parse(path).getroot()
    G=gaiji(root)
    body=root.find('.//'+T+'body')
    out=[];marks=[]  # marks: (pos, lb)
    def walk(e):
        tag=e.tag if isinstance(e.tag,str) else ''
        if tag==T+'lb' and e.get('ed','T')=='T':
            marks.append((sum(len(x) for x in out),e.get('n')))
        elif tag==T+'note':
            if e.get('place') in ('inline','interlinear'):
                out.append('(');
                if e.text: out.append(e.text)
                for c in e: walk(c)
                out.append(')')
            if e.tail: out.append(e.tail)
            return
        elif tag in (T+'rdg',CB+'mulu',T+'head') and tag!=T+'head':
            if e.tail: out.append(e.tail)
            return
        elif tag==T+'g':
            out.append(G.get(e.get('ref'),'〓'))
            if e.tail: out.append(e.tail)
            return
        elif tag in (CB+'docNumber',T+'byline'):
            pass
        if e.text and tag not in (T+'lb',): out.append(e.text)
        for c in e: walk(c)
        if e.tail: out.append(e.tail)
    walk(body)
    txt=''.join(out)
    return txt,marks
if __name__=='__main__':
    txt,marks=extract(sys.argv[1])
    json.dump({'text':txt,'marks':marks},open(sys.argv[2],'w'),ensure_ascii=False)
    print(len(txt),len(marks))
