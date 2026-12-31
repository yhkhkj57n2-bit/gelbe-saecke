import sys; import os; sys.path[:0]=[os.path.dirname(os.path.abspath(__file__)),os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from geo import *
import json, cv2
from skimage.morphology import skeletonize
from scipy.interpolate import RBFInterpolator
from shapely.geometry import LineString, Polygon, mapping
keep=np.load("karten/b6w_linie.npy"); n,lab,st,_=cv2.connectedComponentsWithStats(keep.astype(np.uint8))
def warp(f):
    J=json.load(open(f)); M=np.array(J["M"]); A=np.array(J["pts"])
    if len(A)>40:
        res=A[:,2:4]-np.c_[A[:,:2],np.ones(len(A))]@M; r=RBFInterpolator(A[:,:2]/500,res,smoothing=2,kernel="thin_plate_spline")
        return lambda p:np.c_[p,np.ones(len(p))]@M+r(np.clip(np.asarray(p,float),A[:,:2].min(0)-60,A[:,:2].max(0)+60)/500)
    return lambda p:np.c_[p,np.ones(len(p))]@M
haupt,sued=warp("karten/b6w_fein.json"),warp("karten/b6w_sued_init.json")
import networkx as nx
def pfad(sel):
    m=np.isin(lab,[i for i in range(1,n) if sel(*st[i][:4])]); sk=skeletonize(m); ys,xs=np.nonzero(sk); G=nx.Graph(); S=set(zip(xs,ys))
    for x,y in S:
        for dx,dy in((1,0),(0,1),(1,1),(1,-1)):
            if (x+dx,y+dy) in S: G.add_edge((x,y),(x+dx,y+dy),w=np.hypot(dx,dy))
    G=G.subgraph(max(nx.connected_components(G),key=len)); a=next(iter(G)); d=nx.single_source_dijkstra_path_length(G,a,weight="w"); a=max(d,key=d.get); d,p=nx.single_source_dijkstra(G,a,weight="w"); b=max(d,key=d.get); return p[b]
L={}
for k,sel in {"nordwest":lambda x,y,w,h:x<200 and y<200 and 600<w<1200,"nordost":lambda x,y,w,h:x>1250 and h>2500 and w<1300,"west":lambda x,y,w,h:x<70 and 1050<y<1200,"sued_ost":lambda x,y,w,h:880<x<940 and y>2100,"sued_west":lambda x,y,w,h:x<60 and y>2300 and w<600}.items():
    p=pfad(sel); s=LineString(p).simplify(7); L[k]=[(round(x),round(y)) for x,y in s.coords]; print(k,L[k])
json.dump(L,open("karten/b6w_linien_px.json","w"),default=int)
W={k:[tuple(map(lambda v:round(float(v),1),q)) for q in (sued if k.startswith("sued") else haupt)(np.array(v,float))] for k,v in L.items()}
for k,v in W.items(): print(k,v)
json.dump(W,open("karten/b6w_linien_utm.json","w"))
