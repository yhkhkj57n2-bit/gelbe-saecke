# Gemeinsame Helfer: Kartendaten (Overture-Auszug) laden, in UTM32 (EPSG:25832) umrechnen, Straßennamen vergleichen
import warnings; warnings.filterwarnings("ignore")
import os, re, collections, numpy as np, pyarrow.parquet as pq, pyarrow.compute as pc
from shapely import from_wkb, unary_union
from shapely.ops import transform, nearest_points
from pyproj import Transformer
DATEN=os.environ.get("KARTENDATEN") or os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","daten")
_tr=Transformer.from_crs(4326,25832,always_xy=True).transform; _bk=Transformer.from_crs(25832,4326,always_xy=True).transform
P=lambda g: transform(_tr,g); B=lambda g: transform(_bk,g)
norm=lambda s: re.sub(r"[^a-z0-9äöü]","",re.sub(r"\(.*?\)","",(s or "").lower()).replace("straße","str").replace("strasse","str").replace("ß","ss"))
def grad(e0,n0,e1,n1,rand=0):
    "Rechteck in UTM -> umschließendes Rechteck in Grad"
    x,y=_bk(np.array([e0-rand,e1+rand,e0-rand,e1+rand]),np.array([n0-rand,n0-rand,n1+rand,n1+rand])); return (x.min(),y.min(),x.max(),y.max())
def load(name,ll,cols=None):
    t=pq.read_table(os.path.join(DATEN,f"{name}.parquet"),columns=(cols+["bbox"]) if cols else None); f=lambda k: pc.struct_field(t["bbox"],k)
    return t.filter(pc.and_(pc.and_(pc.less(f("xmin"),ll[2]),pc.greater(f("xmax"),ll[0])),pc.and_(pc.less(f("ymin"),ll[3]),pc.greater(f("ymax"),ll[1])))).to_pylist()
name_=lambda r: (r["names"] or {}).get("primary") if r.get("names") else None
def segments(ll):
    return [dict(id=r["id"],sub=r["subtype"],cls=r["class"],name=name_(r),g=P(from_wkb(r["geometry"])),subclass=r["subclass"]) for r in load("segment",ll,["id","subtype","class","names","geometry","subclass"])]
def buildings(ll):
    out=[]
    for r in load("building",ll): out.append(dict(g=P(from_wkb(r["geometry"])),cls=r.get("class"),name=name_(r),floors=r.get("num_floors"),height=r.get("height")))
    return out
def lines(g): return [q for q in ([g] if g.geom_type=="LineString" else getattr(g,"geoms",[])) if q.geom_type=="LineString" and q.length>0]
def polys(g): return [q for q in ([g] if g.geom_type=="Polygon" else getattr(g,"geoms",[])) if q.geom_type=="Polygon" and q.area>0]
# Gebäude- und Straßenarten, gemeinsam für Druck- und Handykarte
KLEIN={"shed","garage","garages","carport","roof","allotment_house","greenhouse","hut"}
HAUPT={"primary","secondary","tertiary","trunk"}; DUENN={"path","footway","steps","cycleway","bridleway"}
GRUEN={"grass","meadow","park","orchard","vineyard","village_green","garden","allotments","playground"}
def orte(ll,B_,C,arten=("school","cemetery","kindergarten","allotments","industrial","commercial")):
    """Orientierungspunkte, größte zuerst: Schulen, Friedhöfe, große benannte Gebäude; Namen nach der Bezirksdatei gekürzt"""
    o=[]
    for r in load("land_use",ll):
        if name_(r) and r["class"] in arten: g=P(from_wkb(r["geometry"])); o.append((g.area,name_(r),g))
    for b in B_:
        if b["name"] and b["g"].area>200 and b["cls"] not in("service","apartments"): o.append((b["g"].area*1.5,b["name"],b["g"]))
    ER=C.get("orte_ersetzen",{}); o=[(ER.get(n,re.sub(r"\s*(\(.*?\)|\d{4}|e\. ?V\.)","",n).strip()),g) for ar,n,g in sorted(o,key=lambda z:-z[0])]
    return [(n,g) for n,g in o if n]
