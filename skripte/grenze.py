# Aus der alten Bezirkslinie (UTM) + Straßenregel die genaue Grenze berechnen.
# Regel: Ein Haus gehört zu dem Bezirk, in dem seine Straße liegt. Die neue Linie bleibt auf der alten, weicht aber
# dort, wo die alte dicke Linie über Häusern liegt, so aus, dass jedes Haus klar auf einer Seite steht.
# Aufruf: python grenze.py bezirke/6_west.json   -> schreibt bezirke/6_west_grenze.json und bezirke/6_west_adressen.json
import sys, json, math; from geo import *
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union as uu
import shapely, cv2
from scipy.ndimage import distance_transform_edt as edt
cfgf=sys.argv[1]; C=json.load(open(cfgf)); base=cfgf[:-5]
alt=Polygon(C["alte_linie"])
for z in C.get("zusatzflaechen",[]): alt=alt.union(Polygon(z))
for z in C.get("abzug",[]): alt=alt.difference(Polygon(z))
alt=alt.buffer(0); assert alt.geom_type=="Polygon"
x0,y0,x1,y1=[*alt.bounds]; R=60; ll=grad(x0,y0,x1,y1,300)
seg=segments(ll); bld=buildings(ll); bt=shapely.STRtree([b["g"] for b in bld])
roads=collections.defaultdict(list)
for s in seg:
    if s["sub"]=="road" and s["name"]: roads[norm(s["name"])].append(s["g"])
roads={k:unary_union(v) for k,v in roads.items()}
AUS={(a[0],str(a[1]),a[2]) for a in C.get("ausschliessen",[])}; EIN={(a[0],str(a[1]),a[2]) for a in C.get("einschliessen",[])}
KLEIN={"shed","garage","garages","carport","roof","allotment_house","greenhouse","service","transformer_tower","hut"}
adr=[]
for r in load("address",ll,["street","number","unit","geometry"]):
    n=str(r["number"])
    if not re.fullmatch(r"\d{1,3}",n): continue
    g=P(from_wkb(r["geometry"])); k=(r["street"],n,r["unit"])
    rd=roads.get(norm(r["street"])); ap=nearest_points(rd,g)[0] if rd is not None and rd.distance(g)<120 else None
    drin=alt.contains(ap if ap is not None else g)
    if k in AUS or (k[0],"*",None) in AUS: drin=False
    if k in EIN or (k[0],"*",None) in EIN: drin=True
    j=[i for i in bt.query(g.buffer(6)) if bld[i]["g"].distance(g)<=6]; j=min(j,key=lambda i:bld[i]["g"].distance(g)) if j else None
    adr.append(dict(s=r["street"],n=int(n),u=r["unit"],x=round(g.x,1),y=round(g.y,1),drin=drin,alt=alt.contains(g),strasse=ap is not None,geb=None if j is None else int(j),fl=0 if j is None else round(bld[j]["g"].area),kl=None if j is None else bld[j]["cls"]))
# Gartenhäuser: Straßen, an denen (fast) nur Schuppen stehen
by=collections.defaultdict(list); [by[a["s"]].append(a) for a in adr]
gart={s for s,v in by.items() if len(v)>=5 and np.mean([a["kl"] in KLEIN or a["fl"]<50 for a in v])>0.9}|set(C.get("gartenstrassen",[]))
gart-=set(C.get("keine_gartenstrassen",[]))
HU={(a[0],str(a[1]),a[2]) for a in C.get("huetten",[])}      # einzelne Gartenhäuser an Straßen, an denen sonst Wohnhäuser stehen
for a in adr: a["garten"]=a["s"] in gart or (a["s"],str(a["n"]),a["u"]) in HU
for a in adr: a["neben"]=bool(a["u"]) and (a["geb"] is None or a["kl"] in KLEIN or a["fl"]<45)
wohn=[a for a in adr if not a["garten"]]; fest=[a for a in wohn if not a["neben"]]
# Raster 1 m
m=60; X0,Y1=math.floor(x0)-m,math.ceil(y1)+m; W,H=math.ceil(x1-x0)+2*m,math.ceil(y1-y0)+2*m
px=lambda c: np.round(np.c_[np.asarray(c)[:,0]-X0,Y1-np.asarray(c)[:,1]]).astype(np.int32)
def fill(gs,v=1):
    a=np.zeros((H,W),np.uint8)
    for g in gs:
        for p in polys(g): cv2.fillPoly(a,[px(p.exterior.coords)],v)
    return a
gin={a["geb"] for a in fest if a["drin"] and a["geb"] is not None}; gout={a["geb"] for a in fest if not a["drin"] and a["geb"] is not None}-gin
def pts(sel): return [Point(a["x"],a["y"]).buffer(4) for a in fest if a["geb"] is None and a["drin"]==sel]
A=fill([alt]).astype(bool); I=fill([bld[i]["g"] for i in gin]+pts(True)); O=fill([bld[i]["g"] for i in gout]+pts(False))
di,do=edt(I==0),edt(O==0); near=C.get("korridor",14.0)
res=A.copy(); mi=(di<near)&(di<=do); mo=(do<near)&(do<di); res[mi]=True; res[mo]=False
rand=edt(A)+edt(~A); res[rand>C.get("maxabstand",45)]=A[rand>C.get("maxabstand",45)]   # weit weg von der alten Linie bleibt alles, wie es war
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)); u=cv2.morphologyEx(cv2.morphologyEx(res.astype(np.uint8),cv2.MORPH_CLOSE,k),cv2.MORPH_OPEN,k)
u[I>0]=1; u[O>0]=0
n,lab,st,_=cv2.connectedComponentsWithStats(u); u=(lab==1+np.argmax(st[1:,4])).astype(np.uint8)
cs,_=cv2.findContours(u,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)[:,0,:]
neu=Polygon([(X0+x,Y1-y) for x,y in c]).buffer(0); neu=max(polys(neu),key=lambda p:p.area)
# glätten wie mit dem Lineal: Eckpunkte streichen, solange kein Haus (mit etwas Luft) auf die falsche Seite gerät
LUFT=C.get("luft",2.5); hin=uu([bld[i]["g"].buffer(0) for i in gin]+[Point(a["x"],a["y"]).buffer(2) for a in fest if a["drin"]]); hout=uu([bld[i]["g"].buffer(0) for i in gout]+[Point(a["x"],a["y"]).buffer(2) for a in fest if not a["drin"]])
hin=hin.difference(hout.buffer(.1)); hout=hout.difference(hin.buffer(.1))
bi,bo=hin.buffer(LUFT),hout.buffer(LUFT); gem=bi.intersection(bo); bi,bo=bi.difference(gem).union(hin),bo.difference(gem).union(hout); shapely.prepare(bi); shapely.prepare(bo)
r=list(neu.simplify(.8).exterior.coords)[:-1]; AL=alt.exterior; MAXF=C.get("maxflaeche",900)
import functools
@functools.lru_cache(maxsize=None)
def darf(p,q,s_):
    d=Polygon([p,q,s_])
    if d.area<.01: return True,0
    ccw=(q[0]-p[0])*(s_[1]-p[1])-(q[1]-p[1])*(s_[0]-p[0]); aussenecke=(ccw>0)==ORI   # Ecke ragt aus dem Bezirk heraus -> Dreieck wird abgeschnitten
    hind=bi if aussenecke else bo
    if hind.intersects(d) and hind.intersection(d).area>1.0: return False,0
    l=LineString([p,s_]); mx=max(AL.distance(l.interpolate(t,normalized=True)) for t in (.1,.3,.5,.7,.9)); vor=max(AL.distance(Point(q)),AL.distance(Point(p)),AL.distance(Point(s_)))
    return (mx<=max(C.get("spiel",16),vor+1)),d.area
ORI=Polygon(r).exterior.is_ccw
while True:
    best=None; n=len(r)
    for i in range(n):
        g,f=darf(r[i-1],r[i],r[(i+1)%n])
        if g and f<=MAXF and (best is None or f<best[0]): best=(f,i)
    if best is None or n<8: break
    r.pop(best[1])
neu=Polygon(r); assert neu.is_valid
# Von Hand gezogene Stücke: [[von, bis, [Punkte dazwischen]], …] ersetzt die berechnete Linie zwischen den Eckpunkten, die "von" und "bis" am nächsten liegen
for von,bis,da in C.get("handlinie",[]):
    r=list(neu.exterior.coords)[:-1]; nah=lambda q:min(range(len(r)),key=lambda i:math.dist(r[i],q)); i,j=nah(von),nah(bis); r=r[i:]+r[:i]; j=(j-i)%len(r)
    hin_,rest=(r[:j+1],r[j:]+r[:1]); kurz=LineString(hin_).length<LineString(rest).length   # ersetzt wird der kürzere Weg
    neu=Polygon([r[0],*da,*r[j:]] if kurz else [r[0],*da,*r[j:0:-1]]); assert neu.is_valid,("handlinie",von)
# Fertige Nachbarbezirke gelten: Ihre Linie wird übernommen, schmale Lücken dazwischen kommen zu diesem Bezirk
if C.get("nachbarn"):
    N=uu([Polygon(json.load(open(os.path.join(os.path.dirname(cfgf),b+"_grenze.json")))) for b in C["nachbarn"]]); gem=uu([neu,N]); L=gem.buffer(20,join_style=2).buffer(-20,join_style=2).difference(gem).buffer(0)
    luecken=[g for g in polys(L) if g.area>1 and g.distance(neu)<.5 and g.distance(N)<.5 and g.exterior.intersection(gem.buffer(.3)).length>.8*g.exterior.length]
    neu=max(polys(uu([neu]+[g.buffer(.05,join_style=2) for g in luecken]).difference(N).buffer(-.3,join_style=2).buffer(.3,join_style=2)),key=lambda p:p.area); neu=Polygon(neu.exterior.simplify(.4)); print("Anschluss an",", ".join(C["nachbarn"]),"| Lücken geschlossen:",round(sum(g.area for g in luecken)),"m² | Überschneidung:",round(neu.intersection(N).area),"m²")
print(len(r),"Eckpunkte; Fläche",round(neu.area/1e4),"ha | Haus im Bezirk ragt über die Linie:",round(hin.difference(neu).area),"m² | Nachbarhaus ragt herein:",round(hout.intersection(neu).area),"m²")
fal=[a for a in fest if a["drin"]!=neu.buffer(1).contains(Point(a["x"],a["y"])) and a["drin"]!=neu.contains(Point(a["x"],a["y"]))]
print("Adressen im Bezirk:",sum(a["drin"] for a in wohn),"| Hausnummern:",len({(a['s'],a['n']) for a in wohn if a['drin']}),"| Gartenhäuser ausgeblendet:",sum(a["garten"] for a in adr),sorted(gart))
print("Häuser auf der falschen Seite der neuen Linie:",[(a["s"],a["n"],a["u"]) for a in fal])
dev=[alt.exterior.distance(Point(p)) for l in [neu.exterior] for p in [l.interpolate(t) for t in np.arange(0,l.length,5)]]
print(f"Abstand neue Linie zur alten: Median {np.median(dev):.1f} m, 90 % {np.percentile(dev,90):.1f} m, größter {max(dev):.0f} m")
wechsel=[a for a in wohn if a["drin"]!=a["alt"] and alt.exterior.distance(Point(a["x"],a["y"]))<60]
w=collections.defaultdict(list); [w[(a["s"],"rein" if a["drin"] else "raus")].append(str(a["n"])+("/"+a["u"] if a["u"] else "")) for a in sorted(wechsel,key=lambda a:(a["n"],int(a["u"] or 0)))]
print("Haus liegt auf der anderen Seite der alten Linie als seine Straße:"); [print("  ",*k,v) for k,v in w.items()]
json.dump([[round(x,1),round(y,1)] for x,y in neu.exterior.coords],open(base+"_grenze.json","w")); json.dump(adr,open(base+"_adressen.json","w"),ensure_ascii=False)
