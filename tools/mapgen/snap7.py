import re,json,math,sys,cairosvg
from PIL import Image
D=json.load(open('/home/user/mapgen/sites7.json'))
CSS=open('/home/claude/buddha-holy-sites/style.css',encoding='utf-8').read()
rules='\n'.join(l for l in CSS.split('\n') if '.s-' in l or '#asvg .pt' in l or '#asvg .lb' in l or '#asvg .cl' in l)
def snap(k,W=390,H=700,zoom=1.0,fine=None):
    z=D[k];e=z['ext'];w=max(e[2]-e[0],.12)+.1;h=max(e[3]-e[1],.12)+.1
    s=min((W-60)/w,(H-190)/h,6000)*zoom;ss=s/1000;cx=(e[0]+e[2])/2;cy=(e[1]+e[3])/2
    c=rules.replace('#asvg ','')
    c=re.sub(r'stroke-width:([\d.]+)px',lambda m:'stroke-width:%s'%(float(m.group(1))/ss),c)
    c=re.sub(r'stroke-dasharray:([\d.]+) ([\d.]+)',lambda m:'stroke-dasharray:%s %s'%(float(m.group(1))/ss,float(m.group(2))/ss),c)
    c=c.replace('vector-effect:non-scaling-stroke','').replace('var(--serif)','WenQuanYi Zen Hei').replace('var(--sans)','WenQuanYi Zen Hei').replace('var(--wood)','#3a2a1c').replace('var(--seal)','#8a3b24').replace('var(--stone)','#57534a')
    c=re.sub(r':not\(\.fine\) ','.coarse ',c)
    sv=z['svg']
    sv=re.sub(r'<text class="lb[^>]*>',lambda m:m.group(0).replace('<text ',f'<text font-size="{float(re.search(chr(100)+"ata-s=.([\\d.]+)",m.group(0)).group(1))/ss}" ',1),sv)
    r=14/ss
    sv=sv.replace('<circle class="pc" r="1"/>',f'<circle class="pc" r="{r}" stroke-width="{r*.18}"/>').replace('<circle class="ph" r="1"/>',f'<circle class="ph" r="{r*1.25}"/>').replace('<text class="pn"',f'<text class="pn" font-size="{r*1.15}"')
    root='fine' if (fine if fine is not None else s>=300) else 'coarse'
    out=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><style>{c}</style><rect width="{W}" height="{H}" fill="#e9e0c9"/><g class="{root}"><g transform="translate({W/2-cx*s} {H/2-cy*s}) scale({ss})">{sv}</g></g></svg>'
    fn=f'/home/user/mapgen/v_{k}_{zoom}.png';cairosvg.svg2png(bytestring=out.encode(),write_to=fn);return fn,round(s)
if __name__=='__main__':
    ks=sys.argv[1].split(',');zoom=float(sys.argv[2]) if len(sys.argv)>2 else 1
    ims=[];
    for k in ks:
        fn,s=snap(k,zoom=zoom);print(k,'s=',s);ims.append(Image.open(fn))
    c=Image.new('RGB',(sum(i.width for i in ims)+10*len(ims),ims[0].height),'white');x=0
    for i in ims: c.paste(i,(x,0));x+=i.width+10
    c.save('/home/user/mapgen/v_all.png')
