# Kontrollbild: neue Grenze (rot) auf dem alten Scan. Aufruf: python kontrolle.py scan.png "teil.json;x0,y0,x1,y1" [weitere Teile] -- grenze.json AUSGABE.png
import sys, json, numpy as np, cv2
from scipy.interpolate import RBFInterpolator
from shapely.geometry import Polygon, LineString, box
a=sys.argv[1:]; k=a.index("--"); scan,teile,(gf,out)=a[0],a[1:k],a[k+1:k+3]
def hin(f):
    J=json.load(open(f)); M=np.array(J["M"]); A=np.array(J["pts"]); Ai=np.linalg.inv(M[:2].T); inv=lambda w:(np.asarray(w)-M[2])@Ai.T
    if len(A)>40:
        res=A[:,2:4]-np.c_[A[:,:2],np.ones(len(A))]@M; r=RBFInterpolator(A[:,:2]/500,res,smoothing=2,kernel="thin_plate_spline"); lo,hi=A[:,:2].min(0)-60,A[:,:2].max(0)+60
        def g(w):
            p=inv(w)
            for _ in range(6): p=inv(np.asarray(w)-r(np.clip(p,lo,hi)/500))
            return p
        return g
    return inv
im=cv2.imread(scan,0); v=cv2.cvtColor(255-((255-im)*.62).astype(np.uint8),cv2.COLOR_GRAY2BGR); G=np.array(json.load(open(gf)))
L=LineString(G); D=np.array([L.interpolate(t).coords[0] for t in np.arange(0,L.length,4)])
for t in teile:
    f,b=t.split(";"); x0,y0,x1,y1=map(int,b.split(",")); p=hin(f)(D); m=(p[:,0]>=x0)&(p[:,0]<=x1)&(p[:,1]>=y0)&(p[:,1]<=y1); ov=v.copy()
    for i in range(len(p)-1):
        if m[i] and m[i+1]: cv2.line(ov,tuple(np.round(p[i]).astype(int).tolist()),tuple(np.round(p[i+1]).astype(int).tolist()),(20,20,225),11,cv2.LINE_AA)
    v=cv2.addWeighted(ov,.85,v,.15,0)
cv2.imwrite(out,v); print(v.shape)
