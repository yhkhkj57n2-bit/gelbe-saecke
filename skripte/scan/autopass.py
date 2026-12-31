# Grobe Einpassung automatisch finden: Drehung/Maßstab durchprobieren, Verschiebung per Kreuzkorrelation
import sys; import os; sys.path[:0]=[os.path.dirname(os.path.abspath(__file__)),os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from geo import *
import cv2, json, time
def run(scan,out,LL,roi,center,rots,scales,f=0.33,search=260):
    im=cv2.imread(scan,0); x0,y0,x1,y1=roi; S=cv2.resize(im[y0:y1,x0:x1],None,fx=f,fy=f,interpolation=cv2.INTER_AREA)
    S=cv2.GaussianBlur(255-S,(0,0),1.6).astype(np.float32); h,w=S.shape
    bld=[P(from_wkb(r["geometry"])) for r in load("building",LL,["geometry"])]; polys=[np.array(p.exterior.coords)[:,:2] for b in bld for p in (b.geoms if hasattr(b,"geoms") else [b]) if p.area>40]
    W={"primary":13,"secondary":12,"tertiary":12,"residential":10,"unclassified":10,"living_street":9}
    lines=[(np.array(l.coords)[:,:2],W[s["cls"]]) for s in segments(LL) if s["sub"]=="road" and s["cls"] in W for l in (s["g"].geoms if hasattr(s["g"],"geoms") else [s["g"]])]
    best=(-1,)
    for sc in scales:
        for rot in rots:
            a=sc/f*np.exp(1j*np.radians(rot)); pad=int(search/(sc/f)); H,Wd=h+2*pad,w+2*pad      # m je Pixel im verkleinerten Bild
            def g(c): z=((c[:,0]+1j*c[:,1])-complex(*center))/a; return np.round(np.c_[z.real+Wd/2,-z.imag+H/2]).astype(np.int32)
            O=np.full((H,Wd),255,np.uint8)
            for c,wd in lines: cv2.polylines(O,[g(c)],False,0,int(round(wd/(sc/f)))+2)
            for c,wd in lines: cv2.polylines(O,[g(c)],False,255,max(1,int(round(wd/(sc/f)))-1))
            for c in polys: cv2.polylines(O,[g(c)],True,0,1)
            O=cv2.GaussianBlur(255-O,(0,0),1.6).astype(np.float32); r=cv2.matchTemplate(O,S,cv2.TM_CCOEFF_NORMED); _,m,_,p=cv2.minMaxLoc(r)
            if m>best[0]: best=(m,sc,rot,p,a,H,Wd)
    m,sc,rot,p,a,H,Wd=best
    # Pixel (X,Y) im Originalscan -> Welt
    def world(X,Y): u=(X-x0)*f+p[0]-Wd/2; v=-((Y-y0)*f+p[1]-H/2); z=complex(*center)+(u+1j*v)*a; return z.real,z.imag
    o,ex,ey=world(0,0),world(1,0),world(0,1); M=[[ex[0]-o[0],ex[1]-o[1]],[ey[0]-o[0],ey[1]-o[1]],[o[0],o[1]]]
    json.dump(dict(M=M,pts=[],score=float(m)),open(out,"w")); return m,sc,rot
if __name__=="__main__":
    t=time.time(); a=sys.argv
    LL=tuple(map(float,a[3].split(","))); roi=tuple(map(int,a[4].split(","))); c=tuple(map(float,a[5].split(","))); R=tuple(map(float,a[6].split(","))); S=tuple(map(float,a[7].split(",")))
    print("Güte %.3f, m/px %.4f, Drehung %.2f"%run(a[1],a[2],LL,roi,c,np.arange(*R),np.arange(*S)),f"{time.time()-t:.1f}s")
