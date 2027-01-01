# Gesamtkarte aller Bezirke aus den fertigen Handy-Karten: Grenzen, je Straßenabschnitt ein kleines Gebiet, Straßen, Wald und Wasser in grober Form.
# Aufruf: python uebersicht.py  -> ../docs/daten/uebersicht.json und je Bezirk ../docs/daten/nachbarn-<Kennung>.json (Häuser der Nachbarn im Umfeld); danach node fassung.js
import warnings; warnings.filterwarnings("ignore")
import json, glob, os, collections, math, numpy as np, cv2
from scipy.ndimage import distance_transform_edt
from shapely.geometry import shape, Polygon, MultiLineString, Point
from shapely.ops import unary_union, transform, linemerge
from shapely import contains_xy
from pyproj import Transformer
import geo
geo.DATEN=os.environ.get("GRUNDDATEN") or os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","daten","grund"); RUNDUM=(8.76,48.40,9.28,48.63)      # Grundkarte der weiteren Umgebung: Wald, Wasser, Hauptstraßen
HIER=os.path.dirname(os.path.abspath(__file__)); ZIEL=HIER+"/../docs/daten/"; RASTER,WEIT=4,38      # Rasterweite und so weit reicht ein Gebiet um seine Häuser (m)
hin=Transformer.from_crs(4326,25832,always_xy=True).transform; her=Transformer.from_crs(25832,4326,always_xy=True).transform
U=lambda g: transform(hin,g); rund=lambda c,n=5: [[round(float(x),n),round(float(y),n)] for x,y in c]
def grad(g,n=5):
    """UTM -> GeoJSON in Grad, grob gerundet"""
    g=transform(her,g)
    if g.geom_type=="Polygon": return dict(type="Polygon",coordinates=[rund(r.coords,n) for r in [g.exterior,*g.interiors]])
    if g.geom_type=="MultiPolygon": return dict(type="MultiPolygon",coordinates=[[rund(r.coords,n) for r in [p.exterior,*p.interiors]] for p in g.geoms])
    if g.geom_type=="LineString": return dict(type="LineString",coordinates=rund(g.coords,n))
    return dict(type="MultiLineString",coordinates=[rund(l.coords,n) for l in g.geoms])
teile=lambda g,t: [q for q in (g.geoms if hasattr(g,"geoms") else [g]) if q.geom_type==t and not q.is_empty]
merkmal=lambda g,**p: dict(type="Feature",properties=p,geometry=grad(g)); sammlung=lambda l: dict(type="FeatureCollection",features=l)
def alle():
    for f in sorted(glob.glob(ZIEL+"bezirk-*.json")): yield json.load(open(f))
def gebiete(D,grenze,haeuser,ab_von):
    """Raster: jede Stelle gehört zum Abschnitt des nächsten Hauses; daraus je Abschnitt eine Fläche"""
    x0,y0,x1,y1=grenze.bounds; x0-=40; y0-=40; b,h=int((x1-x0)/RASTER)+12,int((y1-y0)/RASTER)+12; bild=np.zeros((h,b),np.int32)
    px=lambda c: np.round(np.array([((x-x0)/RASTER*16,(y-y0)/RASTER*16) for x,y in c])).astype(np.int32)
    for z,g in haeuser:
        for p in teile(g,"Polygon"): cv2.fillPoly(bild,[px(p.exterior.coords)],int(z)+1,shift=4)
    for z,(x,y) in ab_von: bild[int((y-y0)/RASTER),int((x-x0)/RASTER)]=z+1                                       # Hausnummern ohne eigenes Gebäude
    weg,(iy,ix)=distance_transform_edt(bild==0,return_indices=True); voll=np.where(weg*RASTER<=WEIT,bild[iy,ix],0)
    innen=np.zeros((h,b),np.uint8); cv2.fillPoly(innen,[px(grenze.exterior.coords)],1,shift=4); voll[innen==0]=0; aus={}
    for z in np.unique(voll[voll>0]):
        m=cv2.medianBlur((voll==z).astype(np.uint8),5); k,rang=cv2.findContours(cv2.resize(m,None,fx=2,fy=2,interpolation=cv2.INTER_NEAREST),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); l=[]
        for c,r in zip(k,rang[0] if rang is not None else []):
            if r[3]>=0 or len(c)<8: continue
            ring=lambda c: [(x0+(p[0][0]+.5)*RASTER/2-RASTER/2,y0+(p[0][1]+.5)*RASTER/2-RASTER/2) for p in c]; loch=[]; j=r[2]
            while j>=0:
                if len(k[j])>=8 and cv2.contourArea(k[j])*RASTER*RASTER/4>1500: loch.append(ring(k[j]))
                j=rang[0][j][0]
            l.append(Polygon(ring(c),loch).buffer(0))
        g=unary_union([p for p in l if p.area>250]).simplify(4.5)
        if not g.is_empty: aus[int(z)-1]=g if g.is_valid else g.buffer(0)
    return aus
def beschriftung(l,meter=31):
    """Platz für die Namen: im Bezirk, nah an den Häusern, und so, dass sich auf einem schmalen Handy (meter je Bildpunkt) keine überdecken. l: (Name, Grenze, Häuser mit Gewicht)"""
    K=[]; breit=[]
    for n,g,p in l:
        x0,y0,x1,y1=g.bounds; m=np.average([q[:2] for q in p],axis=0,weights=[q[2] for q in p]); gx,gy=np.meshgrid(np.arange(x0,x1,70),np.arange(y0,y1,70)); i=contains_xy(g,gx,gy); q=np.c_[gx[i],gy[i]]
        rand=np.minimum(np.array([g.exterior.distance(Point(*z)) for z in q]),400); wert=np.hypot(*(q-m).T)*.9-rand; K.append((q,wert)); breit.append((max(30,len(n)*7.6+6)*meter,33*meter))
    ort=[int(np.argmin(w)) for _,w in K]
    for _ in range(12):
        for i,(q,w) in enumerate(K):
            stoss=np.zeros(len(q))
            for j,(r,_) in enumerate(K):
                if j!=i: d=np.abs(q-r[ort[j]]); stoss+=np.clip((breit[i][0]+breit[j][0])/2-d[:,0],0,None)*np.clip((breit[i][1]+breit[j][1])/2-d[:,1],0,None)
            ort[i]=int(np.argmin(w+stoss/90))
    return [rund([her(*q[k])])[0] for (q,_),k in zip(K,ort)]
if __name__=="__main__":
    bezirke=[]; GR={}; haus={}; HS={}; NAMEN=[]; fassung=None; mitte=lambda c: (round(sum(p[0] for p in c[:-1])/(len(c)-1),5),round(sum(p[1] for p in c[:-1])/(len(c)-1),5))
    for D in alle():
        b=D["kennung"]; fassung=D["fassung"]; grenze=GR[b]=U(Polygon(D["grenze"])).buffer(0); E=[(z,n,w) for z,q in enumerate(D["abschnitte"]) for n,w in zip(q["n"],q["w"])]; i=len(bezirke); hs=[]; belegt=set(); ort={}
        for q in D["nummern"]["features"]:
            p=q["properties"]
            if p["r"]<3 and (p["e"] not in ort or p["r"]==0): ort[p["e"]]=hin(*q["geometry"]["coordinates"])
        HS[b]=[]
        for q in D["haeuser"]["features"]:
            c=q["geometry"]["coordinates"]; c=c[0] if q["geometry"]["type"]=="Polygon" else c[0][0]; s=mitte(c); e=q["properties"].get("e"); HS[b].append((s,bool(e)))
            if e: haus[s]=(i,e); hs.append((E[e[0]][0],U(shape(q["geometry"])))); belegt.update(e)
        lose=[(E[e][0],p) for e,p in ort.items() if e not in belegt]; fl=gebiete(D,grenze,hs,lose); ab=[]
        for z in set(range(len(D["abschnitte"])))-set(fl):                                                         # eingeklemmte Einzelhäuser: nur das Haus mit etwas Rand
            g=unary_union([g.buffer(5) for q,g in hs if q==z]+[Point(p).buffer(12) for e,p in ort.items() if E[e][0]==z]).simplify(3)
            if not g.is_empty: fl[z]=g
        for z,q in enumerate(D["abschnitte"]): ab.append(dict(s=q["s"],n=q["n"],w=q["w"],f=grad(fl[z]) if z in fl else None))
        bezirke.append(dict(b=b,name=D["name"],rahmen=D["rahmen"],w=sum(w for _,_,w in E),g=grad(grenze.simplify(1.5))["coordinates"][0],ab=ab))
        NAMEN.append((D["name"].replace("Bezirk ",""),grenze,[(*ort[e],max(1,E[e][2])) for e in ort]))
        print(b,len(ab),"Abschnitte, ohne Gebiet:",[q["s"] for q in ab if not q["f"]])
    for B,m in zip(bezirke,beschriftung(NAMEN)): B["m"]=m
    alle_=unary_union(list(GR.values())); nah=alle_.buffer(900); rahmen=U(Polygon([(RUNDUM[i],RUNDUM[j]) for i,j in((0,1),(2,1),(2,3),(0,3))])); F=[]
    def flaeche(l,art,auf,klein,genau):
        g=unary_union([q.buffer(0) for q in l if "Polygon" in q.geom_type]).intersection(rahmen).buffer(auf).buffer(-auf)
        for p in teile(g,"Polygon"):
            if p.area>klein: F.append(merkmal(Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>klein]).simplify(genau),art=art))
    flaeche([geo.P(geo.from_wkb(r["geometry"])) for r in geo.load("land",RUNDUM) if r["subtype"]=="forest"],"wald",14,45000,18)
    W=[(r["class"],geo.P(geo.from_wkb(r["geometry"]))) for r in geo.load("water",RUNDUM)]; flaeche([g for _,g in W],"wasser",2,2500,6)
    L=linemerge(unary_union([g for c,g in W if c=="river" and "Line" in g.geom_type]).intersection(rahmen)); F+=[merkmal(q.simplify(8),art="fluss") for q in teile(L,"LineString") if q.length>300]
    S=geo.segments(RUNDUM); W=[]; aus=geo.DUENN|{"track","service","pedestrian"}
    for a,l,grob in(("haupt",[q["g"] for q in S if q["cls"] in geo.HAUPT|{"motorway"}],6),("strasse",[q["g"].intersection(nah) for q in S if q["sub"]=="road" and q["cls"] not in geo.HAUPT|{"motorway"} and q["cls"] not in aus and q["g"].intersects(nah)],4),("bahn",[q["g"] for q in S if q["sub"]=="rail" and q["cls"]=="standard_gauge"],8)):
        g=unary_union(l).intersection(rahmen); g=linemerge(g) if g.geom_type!="LineString" else g; l=[q.simplify(grob) for q in teile(g,"LineString") if q.length>(120 if a=="bahn" else 40)]; W.append(merkmal(MultiLineString(l),art=a))
    # Nachbarn: wo ihr Name steht (nahe an der gemeinsamen Grenze) und welche grauen Häuser im Umfeld welchem Nachbarn gehören
    for B in bezirke:
        g=GR[B["b"]]; B["nb"]=[]
        for A in bezirke:
            if A is B: continue
            h=GR[A["b"]]; nah=h.intersection(g.buffer(300))
            if nah.area<15000: continue
            for p in sorted(teile(nah,"Polygon"),key=lambda p:-p.area)[:2]:
                if p.area>15000:
                    q=p.buffer(-25); q=q if not q.is_empty else p; B["nb"].append([A["b"],rund([her(*max((r for r in teile(q,"Polygon")),key=lambda r:r.area).representative_point().coords[0])])[0]])
        l=[]; offen=0
        for j,(s,mein) in enumerate(HS[B["b"]]):
            if mein: continue
            t=haus.get(s)
            if t and t[0]!=bezirke.index(B): l.append([j,t[0],t[1]])
            else: offen+=1
        json.dump(l,open(ZIEL+f"nachbarn-{B['b']}.json","w"),separators=(",",":")); print(B["b"],"Häuser der Nachbarn",len(l),"ohne Bezirk",offen)
    A=dict(fassung=fassung,bezirke=bezirke,flaechen=sammlung(F),wege=sammlung(W),hof=[rund(transform(her,Polygon(p.exterior).simplify(25)).exterior.coords) for p in teile(alle_.buffer(900).buffer(-500),"Polygon")]); json.dump(A,open(ZIEL+"uebersicht.json","w"),ensure_ascii=False,separators=(",",":"))
    for k in A: print(k,len(json.dumps(A[k],ensure_ascii=False,separators=(",",":")))//1000,"KB")
