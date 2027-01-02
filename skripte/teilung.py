# Die Stadt als Puzzle: Jede Stelle gehört zu genau einem Bezirk, auch das Niemandsland dazwischen und drumherum (immer zum nächsten Bezirk).
# So bringt jede Handy-Karte nur ihr eigenes Stück mit, und nebeneinandergelegt ergeben sie ohne Lücke und ohne Doppeltes die ganze Stadt. Benutzt von webkarte.py.
import glob, json, os, numpy as np, shapely
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
HIER=os.path.dirname(os.path.abspath(__file__)); PUNKTE=12      # Abstand der Stützpunkte auf den Grenzen (m)
def teilung(weit):
    """{Kennung: (Grenze, Stück)}; das Stück reicht höchstens weit Meter über alle Bezirke hinaus"""
    G={os.path.basename(f)[:-12]:Polygon(json.load(open(f))).buffer(0) for f in sorted(glob.glob(HIER+"/../bezirke/*_grenze.json"))}; alle=unary_union(list(G.values())); rest=alle.buffer(weit,quad_segs=6).simplify(8).difference(alle)
    P=[]; wem=[]
    for b,g in G.items():
        for r in [g.exterior,*g.interiors]: n=max(4,int(r.length/PUNKTE)); P+=[r.interpolate(i/n,normalized=True) for i in range(n)]; wem+=[b]*n
    Z=shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint(P),extend_to=alle.buffer(weit+500))); baum=shapely.STRtree(P); je={b:[] for b in G}
    for z in Z: je[wem[int(baum.query(z,predicate="contains")[0])]].append(z)
    eben=lambda g: MultiPolygon([p for p in shapely.get_parts(g) if p.geom_type=="Polygon" and p.area>1]); namen=list(G)
    aussen=shapely.coverage_simplify([eben(unary_union(je[b]).intersection(rest)) for b in namen],40,simplify_boundary=False)
    return {b:(G[b],unary_union([G[b],a]).buffer(0)) for b,a in zip(namen,aussen)}
if __name__=="__main__":
    T=teilung(1300); s=sum(t.area for _,t in T.values()); print("zusammen",round(s/1e6,2),"km², vereinigt",round(unary_union([t for _,t in T.values()]).area/1e6,2),"km²")
    for b,(g,t) in T.items(): print(b.ljust(10),round(g.area/1e6,2),round(t.area/1e6,2),t.geom_type,len(shapely.get_coordinates(t)),"Punkte")
