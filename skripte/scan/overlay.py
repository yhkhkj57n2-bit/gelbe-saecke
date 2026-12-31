import sys; import os; sys.path[:0]=[os.path.dirname(os.path.abspath(__file__)),os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from geo import *
import cv2, json
scan,aff,out=sys.argv[1:4]; LL=tuple(map(float,sys.argv[4].split(","))); x0,y0,x1,y1=map(int,sys.argv[5].split(",")); f=float(sys.argv[6])
im=cv2.imread(scan,0)[y0:y1,x0:x1]; v=cv2.cvtColor(cv2.resize(255-(255-im)//2,None,fx=f,fy=f,interpolation=cv2.INTER_AREA),cv2.COLOR_GRAY2BGR)
M=np.array(json.load(open(aff))["M"]); Ai=np.linalg.inv(M[:2].T)
g=lambda c: np.round((((np.asarray(c)[:,:2]-M[2])@Ai.T)-[x0,y0])*f).astype(np.int32)
for r in load("building",LL,["geometry"]):
    b=P(from_wkb(r["geometry"]))
    for p in (b.geoms if hasattr(b,"geoms") else [b]): cv2.polylines(v,[g(p.exterior.coords)],True,(0,0,230),1,cv2.LINE_AA)
for s in segments(LL):
    if s["sub"] in("road","rail") and s["cls"] not in("path","footway","track","steps"):
        for l in (s["g"].geoms if hasattr(s["g"],"geoms") else [s["g"]]): cv2.polylines(v,[g(l.coords)],False,(220,120,0) if s["sub"]=="road" else (0,150,0),2,cv2.LINE_AA)
cv2.imwrite(out,v); print(v.shape)
