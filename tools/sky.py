# Makes the night sky: python film/sky.py from the site folder (needs numpy and pillow).
# This is the far sky, which stays put. The brighter stars that move are drawn by chase.js.
import numpy as np, sys; from PIL import Image, ImageFilter
def fbm(H,W,r,base,oct=6):
    out=np.zeros((H,W)); amp=1; tot=0
    for o in range(oct):
        n=base*2**o; g=r.random((max(2,int(n*H/max(H,W))+2),max(2,int(n*W/max(H,W))+2))); im=Image.fromarray((g*65535).astype('uint16')).convert('F') if False else Image.fromarray(g.astype('float32'),'F')
        out+=amp*np.asarray(im.resize((W,H),Image.BICUBIC)); tot+=amp; amp*=.55
    return out/tot
def make(W,H,name,n,ang,cx,cy,wid,seed):
    r=np.random.default_rng(seed); y,x=np.mgrid[0:H,0:W].astype('float32'); S=max(W,H); u=(x-cx*W)/S; v=(y-cy*H)/S; c,s=np.cos(ang),np.sin(ang); along=u*c+v*s; across=-u*s+v*c
    f=fbm(H,W,r,5); g=fbm(H,W,r,9); across=across+(f-.5)*.13
    band=np.exp(-(across/wid)**2)*np.exp(-(along/.75)**2); cloud=band*np.clip(.35+1.7*(g-.33),0,1.5)
    dust=np.exp(-((across+.012)/(wid*.34))**2)*np.clip((fbm(H,W,r,7)-.42)*4.5,0,1); cloud*=1-.72*dust
    haze=np.exp(-((u-.25)**2+(v+.32)**2)/.16)
    night=np.array([6,10,22.]); img=night+haze[...,None]*np.array([5,9,24.])+cloud[...,None]*np.array([19,20,34.])+(cloud**2.2*band)[...,None]*np.array([26,14,4.])
    img+=r.normal(0,.7,(H,W))[...,None]
    tints=np.array([[255,244,226],[255,222,176],[255,206,146],[214,226,255],[240,242,255]])/255.
    p=(.22+2.6*cloud*(1-.5*dust)).ravel(); p/=p.sum(); idx=r.choice(H*W,n,p=p); fl=np.clip(.10*(1-r.random(n))**(-1/1.9),0,3)
    order=np.argsort(fl); k=np.arange(-9,10)
    for j,i in enumerate(order):
        yy,xx=divmod(int(idx[i]),W); a=fl[i]; t=tints[r.choice(5,p=[.4,.2,.08,.17,.15])]
        sg=.62+.35*min(a,1.6); px=np.exp(-(k[:,None]**2+k[None]**2)/(2*sg*sg))*min(a*1.15,1.0)
        if a>.62: px+=np.exp(-np.sqrt(k[:,None]**2+k[None]**2)/2.2)*.16*min(a,1.6)
        y0,x0=yy-9,xx-9
        if y0<0 or x0<0 or y0+19>H or x0+19>W: continue
        if a<=.3: img[y0:y0+19,x0:x0+19]+=px[...,None]*t*215
    Image.fromarray(np.clip(img+r.random((H,W,1))-.5+.5,0,255).astype('uint8')).save(f'static/{name}.webp',quality=82,method=6)
make(2560,1600,'sky',2600,-.62,.66,.36,.13,11); make(1000,1700,'sky-tall',1100,-1.05,.62,.34,.12,5)
