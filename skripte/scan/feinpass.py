# Scan gegen OSM-Gebäude/Straßen automatisch feinjustieren: Kachelweise Kreuzkorrelation -> Passpunkte -> glatte Transformation
import sys; import os; sys.path[:0]=[os.path.dirname(os.path.abspath(__file__)),os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from geo import *
import cv2, json
from scipy.interpolate import RBFInterpolator
scan,aff,out=sys.argv[1:4]; LL=tuple(map(float,sys.argv[4].split(","))); roi=tuple(map(int,sys.argv[5].split(",")))
im=cv2.imread(scan,0); H,W=im.shape; J=json.load(open(aff)); M=np.array(J["M"])      # [x,y,1]@M -> E,N
seg=segments(LL); bld=[P(from_wkb(r["geometry"])) for r in load("building",LL,["geometry"])]
WID=dict(primary=16,secondary=14,tertiary=13,residential=11,unclassified=11,living_street=10,service=6,pedestrian=8)
def inv(M): A=M[:2].T; t=M[2]; Ai=np.linalg.inv(A); return lambda c:(np.asarray(c)[:,:2]-t)@Ai.T
def raster(M):
    f=inv(M); r=np.full((H,W),255,np.uint8)
    cas=[]
    for s in seg:
        if s["sub"]=="road" and s["cls"] in WID:
            for l in (s["g"].geoms if hasattr(s["g"],"geoms") else [s["g"]]): cas.append((np.round(f(l.coords)).astype(np.int32),WID[s["cls"]]/0.6435))
    for c,w in cas: cv2.polylines(r,[c],False,0,int(round(w))+4)
    for c,w in cas: cv2.polylines(r,[c],False,255,int(round(w))-2)
    for b in bld:
        for p in (b.geoms if hasattr(b,"geoms") else [b]):
            if p.area>25: cv2.polylines(r,[np.round(f(p.exterior.coords)).astype(np.int32)],True,0,3)
    return r
g=lambda a:cv2.GaussianBlur(255-a,(0,0),2.2).astype(np.float32)
S=g(im)
for it,(T,R) in enumerate([(260,34),(200,20),(170,14)]):
    O=g(raster(M)); pts=[]
    for y in range(roi[1]+T//2+R,roi[3]-T//2-R,T//2):
        for x in range(roi[0]+T//2+R,roi[2]-T//2-R,T//2):
            t=O[y-T//2:y+T//2,x-T//2:x+T//2]
            if t.std()<22: continue
            c=cv2.matchTemplate(S[y-T//2-R:y+T//2+R,x-T//2-R:x+T//2+R],t,cv2.TM_CCOEFF_NORMED); _,m,_,p=cv2.minMaxLoc(c); dx,dy=p[0]-R,p[1]-R
            c2=c.copy(); cv2.circle(c2,p,9,-1,-1); 
            if m>0.30 and m-c2.max()>0.03 and abs(dx)<R-1 and abs(dy)<R-1: pts.append((x+dx,y+dy,*(np.array([x,y,1])@M),m))
    A=np.array(pts); K=np.ones(len(A),bool)
    for _ in range(12):
        X=np.c_[A[K,0],A[K,1],np.ones(K.sum())]; Mn,*_=np.linalg.lstsq(X,A[K,2:4],rcond=None)
        e=np.hypot(*(np.c_[A[:,0],A[:,1],np.ones(len(A))]@Mn-A[:,2:4]).T); K=e<max(6,2.5*np.median(e[K]))
    M=Mn; print(f"Runde {it+1}: {len(A)} Kacheln, {K.sum()} benutzt, Restfehler Median {np.median(e[K]):.1f} m, 90% {np.percentile(e[K],90):.1f} m")
A=A[K]; s=np.sqrt(abs(np.linalg.det(M[:2]))); print("Maßstab 1:",round(s/(25.4/300)*1000),"Drehung",round(float(np.degrees(np.arctan2(M[0,1],M[0,0]))),2))
# glatte Restkorrektur, per Kreuzvalidierung geprüft
idx=np.arange(len(A)); err=[]
res=A[:,2:4]-np.c_[A[:,0],A[:,1],np.ones(len(A))]@M
for k in range(5):
    tr_,te=idx%5!=k,idx%5==k; f=RBFInterpolator(A[tr_,:2]/500,res[tr_],smoothing=2,kernel="thin_plate_spline"); err+=list(np.hypot(*(f(A[te,:2]/500)-res[te]).T))
print(f"nach Feinkorrektur (Kreuzvalidierung): Median {np.median(err):.1f} m, 90% {np.percentile(err,90):.1f} m")
json.dump(dict(M=M.tolist(),pts=A[:,:4].tolist()),open(out,"w"))
