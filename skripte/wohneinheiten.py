# Wohneinheiten und Haushalte je Bezirk schätzen: Zensus 2022 (100-m-Gitter), je Zelle auf die Wohngebäude verteilt.
# Aufruf: python wohneinheiten.py ../bezirke/6_west.json  -> ../bezirke/6_west_zahlen.json
import sys, json; from geo import *
from shapely.geometry import Point
from pyproj import Transformer
base=sys.argv[1][:-5]; A=json.load(open(base+"_adressen.json")); to=Transformer.from_crs(25832,3035,always_xy=True)
X,Y=to.transform(np.array([a["x"] for a in A]),np.array([a["y"] for a in A])); cell=[(int(x//100*100+50),int(y//100*100+50)) for x,y in zip(X,Y)]
b=(min(c[0] for c in cell),max(c[0] for c in cell),min(c[1] for c in cell),max(c[1] for c in cell))
def zellen(f):
    t=pq.read_table(os.path.join(DATEN,f+".parquet"),filters=[("x",">=",b[0]),("x","<=",b[1]),("y",">=",b[2]),("y","<=",b[3])]); return {(int(x),int(y)):float(v) for x,y,v in zip(t["x"].to_numpy(),t["y"].to_numpy(),t["value"].fill_null(0).to_numpy())}
W=collections.Counter(); [W.update(zellen(f"z22_dbs_{i}")) for i in range(1,11)]; H=zellen("z22_households_0")
xs=[a["x"] for a in A]; ys=[a["y"] for a in A]; bld=buildings(grad(min(xs),min(ys),max(xs),max(ys),100)); 
from shapely import STRtree
bt=STRtree([q["g"] for q in bld]); GESCH=dict(apartments=3); KEIN={"industrial","commercial","retail","school","kindergarten","church","chapel","shed","garage","garages","carport","roof","service","transformer_tower","government","office","warehouse","barn","greenhouse","sports_centre","sports_hall","hospital","civic","public","allotment_house","hut","supermarket","parking","university","college","library"}
gb=[]
for a in A:
    p=Point(a["x"],a["y"]); j=[i for i in bt.query(p.buffer(6)) if bld[i]["g"].distance(p)<=6]; gb.append(min(j,key=lambda i:bld[i]["g"].distance(p)) if j else None)
n=collections.Counter(g for g in gb if g is not None); w=[]
for g in gb:
    if g is None: w.append(0.0); continue
    q=bld[g]; f=q["floors"] or (max(1,round(q["height"]/3.1)) if q["height"] else GESCH.get(q["cls"],2)); w.append(0.0 if q["cls"] in KEIN or q["g"].area<40 else min(q["g"].area,1500)*min(f,12)/n[g])
sw=collections.Counter(); na=collections.Counter(cell); [sw.update({c:v}) for c,v in zip(cell,w)]
we=hh=0.0; rand=set(); 
for a,c,v in zip(A,cell,w):
    q=v/sw[c] if sw[c]>0 else 1/na[c]
    if a["drin"]: we+=W.get(c,0)*q; hh+=H.get(c,0)*q
for c in set(cell):
    s={a["drin"] for a,d in zip(A,cell) if d==c}
    if len(s)>1: rand.add(c)
D=[a for a in A if a["drin"] and not a["garten"]]
Z=dict(hausnummern=len({(a["s"],a["n"]) for a in D}),adressen=len(D),wohneinheiten=round(we),haushalte=round(hh),wohnungen_in_grenzzellen=round(sum(W.get(c,0) for c in rand)))
json.dump(Z,open(base+"_zahlen.json","w")); print(Z)
