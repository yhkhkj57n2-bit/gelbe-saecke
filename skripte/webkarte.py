# Daten für die Handy-Karte eines Bezirks: gleiche Grundlage wie die Druckkarte, als GeoJSON in Grad.
# Jede Karte enthält nur ihr Stück der Stadt (teilung.py), die Umgebung kommt aus den Karten der anderen Bezirke. Ändert sich eine Grenze, deshalb auch die Nachbarn neu bauen.
# Aufruf: python webkarte.py ../bezirke/6_west.json  -> ../docs/daten/bezirk-6_west.json; danach node fassung.js
import sys, json, networkx as nx; from geo import *
from shapely.geometry import Polygon, Point, LineString, box
from shapely.strtree import STRtree
from problemstellen import umbenennen; from reihenfolge import lage; from stichwege import stichwege; from teilung import teilung
RAND,WEIT=420,1300                         # so weit reichen kleine Wege bzw. alles andere über die Bezirke hinaus (m)
f=sys.argv[1]; base=f[:-5]; kurz=os.path.basename(base); C=json.load(open(f)); lade=lambda t: json.load(open(f"{base}_{t}.json"))
grenze=Polygon(lade("grenze")); ADR=[a for a in lade("adressen") if not a["garten"]]; AB=lade("abschnitte")["abschnitte"]; PST=lade("problemstellen"); WE=lade("wohneinheiten")
e0,n0,e1,n1=grenze.bounds; rahmen=box(e0-WEIT,n0-WEIT,e1+WEIT,n1+WEIT)      # rahmen: in diesem Rechteck gelten Umrisse von Problemstellen (logik.js), deshalb nicht kleiner machen
T=teilung(WEIT); stueck=T[kurz][1]; nah=stueck.intersection(unary_union([g for g,_ in T.values()]).buffer(RAND)); ll=grad(*stueck.bounds)
def koord(c): return [[round(float(x),6),round(float(y),6)] for x,y in c]
def geo(g):
    """UTM-Geometrie -> GeoJSON-Geometrie in Grad"""
    if g.geom_type in("Polygon","MultiPolygon"):
        p=[[koord(B(r).coords) for r in [q.exterior,*q.interiors]] for q in polys(g)]; return dict(type="Polygon",coordinates=p[0]) if len(p)==1 else dict(type="MultiPolygon",coordinates=p)
    if g.geom_type=="Point": return dict(type="Point",coordinates=koord([B(g).coords[0]])[0])
    l=[koord(B(q).coords) for q in lines(g)]; return dict(type="LineString",coordinates=l[0]) if len(l)==1 else dict(type="MultiLineString",coordinates=l)
def merkmal(g,**p): return dict(type="Feature",properties={k:v for k,v in p.items() if v is not None},geometry=geo(g))
def sammlung(l): return dict(type="FeatureCollection",features=l)
# Einheiten: jede Hausnummer (12 samt 12/1, 12/2) bekommt eine laufende Nummer, Abschnitt für Abschnitt
zu_abschnitt={(z["strasse"],n):z["id"] for z in AB for n in z["nummern"]}; einheit={k:i for i,k in enumerate(zu_abschnitt)}; ohne_zusatz=lambda t: re.sub(r"\s*\(.*?\)","",t).strip()
assert len({(ohne_zusatz(s),n) for s,n in einheit})==len(einheit),"Straßenname nach dem Kürzen doppelt"
# Flächen
fl=[]
for name,flt,art in (("land",lambda r:r["subtype"]=="forest","wald"),("land_use",lambda r:r["class"] in GRUEN,"gruen"),("land_use",lambda r:r["class"]=="cemetery","friedhof"),("land_use",lambda r:r["class"] in("pitch","track"),"sport"),("water",lambda r:True,"wasser")):
    for r in load(name,ll):
        if not flt(r): continue
        g=P(from_wkb(r["geometry"]))
        if "Polygon" in g.geom_type:
            g=g.simplify(.4 if nah.intersects(g) else 2).buffer(0).intersection(stueck)      # erst vereinfachen, dann schneiden: sonst passen die Ränder der Stücke nicht aneinander
            if polys(g): fl.append(merkmal(unary_union(polys(g)),art=art))
        elif name=="water" and lines(g.intersection(stueck)): fl.append(merkmal(g.simplify(.4).intersection(stueck),art="fluss" if r["class"]=="river" else "bach",name=name_(r)))
# Straßen und Bahn; Namen je Straße zusammengefasst, damit lange Beschriftungen Platz finden
seg=umbenennen(segments(ll),C); meine={norm(a["s"]) for a in ADR if a["drin"]}; wege=[]; namen=collections.defaultdict(list); innen=grenze.buffer(15); rundum=[]; streif=grenze.buffer(45).difference(stueck)
for q in seg:
    g=q["g"].simplify(.3).intersection(stueck)
    if q["sub"]=="road" and q["subclass"] not in("parking_aisle","sidewalk","crosswalk") and q["cls"] not in DUENN|{"steps"}: rundum+=lines(q["g"].simplify(.3).intersection(streif))      # Straßen des Nachbarn gleich hinter der Grenze: nur für den Marker, gezeichnet werden sie dort
    if not lines(g) and not q["g"].intersects(innen): continue
    if q["sub"]=="rail":
        if lines(g): wege.append(merkmal(g,art="bahn"))
        continue
    if q["sub"]!="road" or q["subclass"] in("parking_aisle","sidewalk","crosswalk"): continue
    c=q["cls"] or "unknown"
    if not nah.intersects(g) and not q["g"].intersects(innen) and c not in HAUPT|{"residential","unclassified","living_street"}: continue
    art="haupt" if c in HAUPT else "treppe" if c=="steps" else "weg" if c in DUENN else "zufahrt" if q["subclass"]=="driveway" or c in("service","track","unknown") else "strasse"
    if lines(g): wege.append(merkmal(g,art=art))
    if q["name"] and (c not in DUENN|{"track"} or norm(q["name"]) in meine): namen[q["name"]].append(q["g"])      # ganz, geschnitten wird unten
def zuege(gs):
    """Straße mit Abzweigungen in möglichst lange durchgehende Linien zerlegen, damit der Name darauf Platz hat"""
    G_=nx.MultiGraph(); kn=lambda p:(round(p[0],1),round(p[1],1)); out=[]
    for l in lines(unary_union(gs)): G_.add_edge(kn(l.coords[0]),kn(l.coords[-1]),laenge=l.length,g=l)
    while G_.number_of_edges():
        best=None; G_.remove_nodes_from(list(nx.isolates(G_)))
        for teil in list(nx.connected_components(G_)):
            fern=lambda k: (lambda d:max(d,key=d.get))(nx.single_source_dijkstra_path_length(G_,k,weight="laenge")); u=fern(next(iter(sorted(teil)))); v=fern(u); w=nx.dijkstra_path(G_,u,v,weight="laenge") if u!=v else [u]
            kanten=[min(((k,d) for k,d in G_[x][y].items()),key=lambda z:z[1]["laenge"]) for x,y in zip(w,w[1:])] or [next((k,d) for _,_,k,d in G_.edges(u,keys=True,data=True))]; L=sum(d["laenge"] for _,d in kanten)
            if best is None or L>best[0]: best=(L,w if len(w)>1 else [u,u],kanten)
        c=[]
        for x,y,(k,d) in zip(best[1],best[1][1:],best[2]):
            p=list(d["g"].coords); p=p if kn(p[0])==x else p[::-1]; c+=p if not c else p[1:]; G_.remove_edge(x,y,k)
        if best[0]>18: out.append(LineString(c))
    return out
# Gehört die Straße zu einem anderen Bezirk, steht ihr Name in dessen Karte: Kurze Stummel hier bleiben ohne
andere={norm(a["s"]) for o in T if o!=kurz for a in json.load(open(f"{os.path.dirname(base)}/{o}_adressen.json")) if a["drin"]}
schrift=[]
for n,gs in sorted(namen.items()):
    drin=norm(n) in meine
    for l in zuege(gs):
        for teil,hier in ((l.intersection(innen),True),(l.difference(innen).intersection(stueck),False)) if drin else ((l.intersection(stueck),False),):
            for t in lines(teil):
                if t.length>(80 if not hier and norm(n) in andere else 18): schrift.append(merkmal(t.simplify(1.5),name=n,hier=int(hier),l=round(t.length)))
# Häuser mit ihren Einheiten
meins=unary_union([stueck.buffer(10)]+[Point(a["x"],a["y"]).buffer(7) for a in ADR if a["drin"]])      # einzelne Häuser stehen jenseits der Linie, ihre Nummer gehört aber hierher
B_=[b for b in buildings(grad(*meins.bounds)) if b["g"].intersects(meins)]; G=[b["g"] for b in B_]; bt=STRtree(G); zu=collections.defaultdict(set)
drin_=[(Point(a["x"],a["y"]),einheit[a["s"],a["n"]]) for a in ADR if a["drin"]]; daneben=[]
for p,u in drin_:
    j=[(G[i].distance(p),int(i)) for i in bt.query(p.buffer(6)) if G[i].distance(p)<=6]
    if j and min(j)[0]<.5: zu[min(j)[1]].add(u)
    elif j: daneben.append((u,sorted(j)))
fest={i:set(v) for i,v in zu.items()}                                       # Punkt neben dem Haus: nicht an ein Haus hängen, in dem schon eine andere Nummer liegt
for u,j in daneben:
    i=next((i for _,i in j if fest.get(i,{u})=={u}),None)
    if i is not None: zu[i].add(u)
# Gebäude ohne eigene Hausnummer (Anbau, Hinterhaus, Werkstatt) gehören zum nächsten Haus mit Nummer: sie werden mit ihm grün und lassen sich antippen
mit=sorted(zu); mt=STRtree([G[i] for i in mit]); punkte=collections.defaultdict(list); [punkte[u].append(p) for p,u in drin_]
for i,b in enumerate(B_):
    if i in zu or b["cls"] in KLEIN or b["g"].area<30 or not grenze.contains(b["g"].representative_point()): continue
    j=[(G[i].distance(G[mit[k]]),mit[k]) for k in mt.query(G[i].buffer(30)) if G[i].distance(G[mit[k]])<=30]
    if j: dazu=min(j)[1]; fest[i]={min(fest.get(dazu) or zu[dazu],key=lambda u:(min(p.distance(G[i]) for p in punkte[u]),u))}
for i in fest:
    if i not in zu: zu[i]=fest[i]
# An der Grenze: Trägt ein Haus eine Nummer eines anderen Bezirks, steht es in dessen Karte und hier nicht noch einmal
fremd=set()
for o,(g,_) in T.items():
    if o==kurz or g.distance(stueck)>30: continue
    for a in json.load(open(f"{os.path.dirname(base)}/{o}_adressen.json")):
        p=Point(a["x"],a["y"])
        if a["drin"] and not a["garten"] and stueck.distance(p)<12: fremd.update(int(i) for _,i in sorted((G[i].distance(p),i) for i in bt.query(p.buffer(6)) if G[i].distance(p)<=6)[:1])
haus=[merkmal(b["g"],e=sorted(zu[i]) if i in zu else None,k=1 if (b["cls"] in KLEIN or b["g"].area<30) and i not in zu else None) for i,b in enumerate(B_) if i in zu or i not in fremd and stueck.contains(b["g"].representative_point())]
# Hausnummern: r = Rang für die Beschriftung (0 Hauptnummer, 1 Zusatz wie 12/1, 2 Nebengebäude, 3 gehört zu keinem Bezirk)
nr=[]; haupt={(a["s"],a["n"]) for a in ADR if a["drin"] and not a["u"]}
for a in ADR:
    p=Point(a["x"],a["y"]); t=str(a["n"])+("/"+a["u"] if a["u"] else "")
    if a["drin"]: nr.append(merkmal(p,t=t,s=ohne_zusatz(a["s"]),e=einheit[a["s"],a["n"]],r=0 if not a["u"] else 2 if (a["s"],a["n"]) in haupt and (a["neben"] or a["fl"]<45 or a["kl"] in KLEIN) else 1))
    elif not a["u"] and grenze.distance(p)<250 and stueck.contains(p): nr.append(merkmal(p,t=t,r=3))
pk=[]; schon=set()
for n,g in orte(ll,B_,C):
    g=g.intersection(grenze)
    if n not in schon and polys(g): schon.add(n); pk.append(merkmal(g.representative_point(),name=n))
alle=unary_union([g for g,_ in T.values()])
for n,g in orte(ll,B_,C,("school","cemetery","kindergarten")):                                    # außerhalb aller Bezirke nur, was zur Orientierung hilft: Kliniken, Schulen, Friedhöfe
    p=g.representative_point()
    if n not in schon and g.area>1800 and stueck.contains(p) and not alle.contains(p): schon.add(n); pk.append(merkmal(p,name=n))
mit_linie={norm(z["strasse"]) for z in AB if z["linien"]}; ohne=collections.defaultdict(list)          # Abschnitte ohne eigene Straßenlinie bekommen ihren Namen als Punkt
for a in ADR:
    if a["drin"] and not a["u"] and norm(a["s"]) not in mit_linie and not next(z for z in AB if z["id"]==zu_abschnitt[a["s"],a["n"]])["linien"]: ohne[zu_abschnitt[a["s"],a["n"]]].append((a["x"],a["y"]))
gruppe=[merkmal(Point(np.mean(v,0)),name=ohne_zusatz(next(z["strasse"] for z in AB if z["id"]==k))) for k,v in ohne.items()]
# Lage jeder Nummer an der Straße und Straßenstücke mit der Nummer links und rechts (t: ab Punkt i, links, rechts)
ort_=collections.defaultdict(list); [ort_[a["s"],a["n"]].append(a) for a in ADR if a["drin"]]
mitte={k:tuple(np.mean([(a["x"],a["y"]) for a in ([q for q in v if not q["u"]] or v)],0)) for k,v in ort_.items()}; abschnitte=[]; strecken=[]
stich=stichwege(AB,mitte,[q["g"] for q in seg if q["sub"]=="road" and q["subclass"] not in("parking_aisle","sidewalk","crosswalk") and q["cls"] not in DUENN|{"steps"}],grenze); abseits={k for s in stich for k in s["haeuser"]}
for z in AB:
    S_,N=z["strasse"],z["nummern"]; o,stk=lage(z,{n:mitte[S_,n] for n in N},{n for n in N if (S_,n) in abseits}); abschnitte.append(dict(id=z["id"],s=ohne_zusatz(S_),n=N,w=[WE[S_][str(n)] for n in N],o=[o[n][0] for n in N],g=[o[n][1] for n in N]))
    for t in stk:
        c=[]; wo=[]
        for l,li,re_ in t:
            k=koord(B(l).coords); wo.append([max(0,len(c)-1),einheit[S_,li],einheit[S_,re_]]); c+=k if not c else k[1:]
        strecken.append(dict(c=c,t=wo))
# Stichwege: n zählt sie durch, e nennt ihre Häuser
for i,s in enumerate(stich,1):
    for t in s["stuecke"]:
        c=[]; wo=[]
        for l,li,re_ in t: k=koord(B(l).coords); wo.append([max(0,len(c)-1),einheit[li],einheit[re_]]); c+=k if not c else k[1:]
        strecken.append(dict(c=c,t=wo,n=i,e=sorted(einheit[k] for k in s["haeuser"])))
print("Stichwege",len(stich),"mit",len(abseits),"Häusern:","; ".join(", ".join(f"{a} {n}" for a,n in s["haeuser"]) for s in stich))
w,s,o,n=grad(*rahmen.bounds)
D=dict(fassung=2,kennung=kurz,name=C["name"],ort=C["ort"],stand=C["stand"].replace("Stand ",""),rahmen=[round(v,5) for v in (w,s,o,n)],bezirk=[round(v,5) for v in grad(*grenze.bounds)],
    grenze=koord(B(grenze).exterior.coords),rundum=[koord(B(l).coords) for l in rundum if l.length>1],druck=C.get("druck"),luftbild=C.get("luftbild",{}).get("aufnahme"),abschnitte=abschnitte,strecken=strecken,
    probleme=[dict(nr=p["nr"],name=p["name"],**{k:v for q in C["problemstellen"] if q["nr"]==p["nr"] for k,v in q.items() if k in("hinweis","kennung") and v},umriss=[koord(B(Polygon(q)).exterior.coords) for q in p["umriss"]]) for p in PST],
    flaechen=sammlung(fl),wege=sammlung(wege),haeuser=sammlung(haus),nummern=sammlung(nr),strassennamen=sammlung(schrift),orte=sammlung(pk+[]),gruppen=sammlung(gruppe))
ziel=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","docs","daten"); os.makedirs(ziel,exist_ok=True); t=json.dumps(D,ensure_ascii=False,separators=(",",":")); open(f"{ziel}/bezirk-{kurz}.json","w").write(t)
print(kurz,round(len(t)/1e3),"kB |",{k:len(v["features"]) for k,v in D.items() if isinstance(v,dict) and "features" in v},"| Abschnitte",len(AB),"| Einheiten",len(einheit),"| Wohneinheiten",sum(sum(z["w"]) for z in abschnitte),"| Straßenstücke",sum(len(q["t"]) for q in strecken),"| Häuser mit Einheit",sum("e" in x["properties"] for x in haus),"| Rahmen",D["rahmen"])
