# Packs five painted strips of a Kin (idle, move, attack, skill, summon; 6 figures each on a flat green or magenta ground)
# into one 6x5 sheet of 176 px cells for public/art/kin/. usage: KIN_DIR=<folder>/ python3 tools/kin-pack.py <kin id> ...
import sys, json, os, numpy as np
from PIL import Image
D=os.environ.get('KIN_DIR','./kin/')  # holds raw/<kin>_<pose>.png strips; writes out/<kin>.webp
names=['idle','move','attack','skill','summon']
C=176
def key(im):
    a=np.asarray(im.convert('RGB')).astype(np.float32)
    r,g,b=a[...,0],a[...,1],a[...,2]
    cr=a[:12,:12].reshape(-1,3).mean(0)
    mag = cr[0]>cr[1] and cr[2]>cr[1]
    if mag:
        d=np.minimum(r,b)-g
        al=1-np.clip((d-40)/(110-40),0,1)
        edge=(al<1)|(d>30)
        r2=np.where(edge,np.minimum(r,g+40),r); b2=np.where(edge,np.minimum(b,g+40),b); g2=g
    else:
        d=g-np.maximum(r,b)
        al=1-np.clip((d-18)/(70-18),0,1)
        r2,b2=r,b; g2=np.where(d>0,np.minimum(g,np.maximum(r,b)+6),g)
    wh=(r>236)&(g>236)&(b>236)
    if wh.mean()>0.12:
        from scipy import ndimage as ndi
        lab,nl=ndi.label(wh)
        if nl:
            sz=ndi.sum(wh,lab,range(1,nl+1)); bigl=np.where(sz>wh.size*0.01)[0]+1
            card=np.isin(lab,bigl); card=ndi.binary_dilation(card,iterations=3)
            al=np.where(card,0,al)
    return np.dstack([r2,g2,b2,al*255]).astype(np.uint8)
def pack(kid, src=None):
    frames={}; maxw=maxh=0; idleh=0; grid=[]
    for n in names:
        k=key(Image.open(src[n] if src else D+'raw/%s_%s.png'%(kid,n)))
        H,W=k.shape[:2]; al=k[...,3]>60
        # a strip drawn as a grid of several rows: read the figures row by row
        rs=al.sum(1)>2; bands=[]; st=None; gap=0
        for y in range(H+1):
            on = y<H and rs[y]
            if on:
                if st is None: st=y
                gap=0; end=y+1
            elif st is not None:
                gap+=1
                if gap>H*0.012 or y==H: bands.append((st,end)); st=None
        def runs_of(y0,y1):
            c=al[y0:y1].sum(0)>2; out=[]; s0=None; g=0
            for x in range(W+1):
                on = x<W and c[x]
                if on:
                    if s0 is None: s0=x
                    g=0; e=x+1
                elif s0 is not None:
                    g+=1
                    if g>W*0.012 or x==W:
                        if e-s0>W*0.03: out.append((s0,e))
                        s0=None
            return out
        big=[(y0,y1,runs_of(y0,y1)) for y0,y1 in bands if y1-y0>H*0.18]
        big=[b for b in big if len(b[2])>=3]
        if len(big)==1 and (len(big[0][2])>=9 or (len(big[0][2])==6 and n in ('idle','move'))): many=True
        else: many=False
        if len(big)>=2 or many:
            grid.append(n); figs=[]
            for y0,y1,rr in big:
                for a,b in rr:
                    rows=np.where(al[y0:y1,a:b].sum(1)>1)[0]
                    figs.append((a,y0+rows[0],b,y0+rows[-1]+1,y1))
            if len(figs)>6: figs=[figs[round(i*(len(figs)-1)/5)] for i in range(6)]
            while len(figs)<6: figs.append(figs[-1])
            fr=[]
            for x0,y0,x1,y1,gy in figs:
                fr.append((Image.fromarray(k[y0:y1,x0:x1],'RGBA'), max(0,gy-y1)))
                maxw=max(maxw,x1-x0); maxh=max(maxh,gy-y0)
            frames[n]=fr
            continue
        cw=W/6
        cols=al.sum(0)>2
        runs=[];s=None
        for x in range(W+1):
            on = x<W and cols[x]
            if on and s is None: s=x
            if not on and s is not None: runs.append((s,x)); s=None
        cell=[[] for _ in range(6)]
        for a,b in runs:
            if b-a<3: continue
            if b-a>cw*1.25: # frames touch: cut at the cell lines
                for i in range(6):
                    lo,hi=max(a,int(i*cw)),min(b,int((i+1)*cw))
                    if hi-lo>3: cell[i].append((lo,hi))
            else: cell[min(5,int(((a+b)/2)//cw))].append((a,b))
        ground=0; boxes=[]
        for i in range(6):
            if not cell[i]: boxes.append(None); continue
            x0=min(a for a,b in cell[i]); x1=max(b for a,b in cell[i])
            rows=np.where(al[:,x0:x1].sum(1)>1)[0]
            if len(rows)==0: boxes.append(None); continue
            y0,y1=rows[0],rows[-1]+1
            boxes.append((x0,y0,x1,y1)); ground=max(ground,y1)
        fr=[]
        for bx in boxes:
            if bx is None: fr.append(None); continue
            x0,y0,x1,y1=bx
            fr.append((Image.fromarray(k[y0:y1,x0:x1],'RGBA'), ground-y1))
            maxw=max(maxw,x1-x0); maxh=max(maxh,ground-y0)
        if n=='idle': idleh=float(np.median([b[3]-b[1] for b in boxes if b]))
        frames[n]=fr
    idf=[f for f in frames['idle'] if f]
    ih=float(np.median([f[0].height for f in idf])); iw=max(f[0].width for f in idf)
    sc=min(124/ih,(C-12)/iw); idleh=ih
    sheet=Image.new('RGBA',(C*6,C*5),(0,0,0,0))
    for r,n in enumerate(names):
        fl=[f for f in frames[n] if f]
        ref=(fl[-1] if n=='summon' else fl[0])[0].height if fl else ih
        asc=sc if n=='idle' else min(sc*1.8,max(sc*0.55,124/ref))
        for c,f in enumerate(frames[n]):
            if f is None: continue
            im,lift=f
            fs=min(asc,(C-4)/im.width,(C-8)/(im.height+lift))
            w,h=max(1,round(im.width*fs)),max(1,round(im.height*fs))
            sheet.alpha_composite(im.resize((w,h),Image.LANCZOS),(c*C+(C-w)//2, r*C+C-6-round(lift*fs)-h))
    sheet.save(D+'out/%s.webp'%kid,quality=88,method=6)
    bg=Image.new('RGBA',sheet.size,(120,170,110,255)); bg.alpha_composite(sheet); bg.convert('RGB').resize((C*3,C*5//2)).save(D+'out/%s_view.jpg'%kid,quality=80)
    empty=sum(1 for n in names for f in frames[n] if f is None)
    return {'idleH':float(round(idleh*sc,1)),'sc':float(round(sc,3)),'empty':empty,'grid':grid,'kb':os.path.getsize(D+'out/%s.webp'%kid)//1024}
if __name__=='__main__':
    st={}
    for kid in sys.argv[1:]:
        try: st[kid]=pack(kid)
        except Exception as e: st[kid]={'err':repr(e)}
        print(kid,st[kid],flush=True)
    p=D+'out/stats.json'; old=json.load(open(p)) if os.path.exists(p) else {}
    old.update(st); json.dump(old,open(p,'w'),indent=1)
