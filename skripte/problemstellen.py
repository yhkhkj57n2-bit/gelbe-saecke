# Problemstellen als Flächen: betroffene Straße mit ihren Häusern oder eine Gebäudegruppe, als Umriss in EPSG:25832
# Aufruf: python problemstellen.py ../bezirke/6_west.json  -> 6_west_problemstellen.json
import sys, json, math; from geo import *
from shapely.geometry import Polygon, Point, LineString, mapping, box
from shapely.strtree import STRtree
def umbenennen(seg,C):
    """Straßennamen, die in der Kartengrundlage nicht zu den amtlichen Adressen passen, nach der Bezirksdatei berichtigen"""
    for u in C.get("strassen_umbenennen",[]):
        neu=[]
        for q in seg:
            if q["sub"]=="road" and q["name"]==u["statt"] and (not u.get("klasse") or q["cls"]==u["klasse"]):
                if not u.get("um"): q["name"]=u["name"]; continue
                z=Polygon(u["um"]); i,a=q["g"].intersection(z),q["g"].difference(z)
                if not i.is_empty and i.length>3: neu.append({**q,"g":i,"name":u["name"]}); q["g"]=a
        seg=[q for q in seg if not q["g"].is_empty]+neu
    return seg
def glatt(p,n=2):
    """Ecken abrunden (Chaikin), damit die Linie wie von Hand gezogen aussieht"""
    c=np.array(Polygon(p.exterior).simplify(1.2).exterior.coords)[:-1]
    for _ in range(n): d=np.roll(c,-1,0); c=np.stack([.75*c+.25*d,.25*c+.75*d],1).reshape(-1,2)
    return Polygon(c)
def umrisse(C,ADR,G,seg):
    """C: Bezirksdatei, ADR: Adressen, G: Gebäude (Polygone), seg: Straßen -> Liste mit nr, name, flaeche, adressen, linien, gebaeude"""
    bt=STRtree(G); out=[]
    def haus(a):
        p=Point(a["x"],a["y"]); j=[i for i in bt.query(p.buffer(6)) if G[i].distance(p)<=6]
        return min(j,key=lambda i:G[i].distance(p)) if j else None
    hof=[haus(a) for a in ADR]
    for pr in C["problemstellen"]:
        if pr.get("umriss"):                                              # von Hand eingekreist (skripte/uebernehmen.py)
            f=unary_union([glatt(Polygon(q)) for q in pr["umriss"]]); drin_=[a for a in ADR if a["drin"] and f.contains(Point(a["x"],a["y"]))]
            out.append(dict(nr=pr["nr"],name=pr["name"],flaeche=f,adressen=[[a["s"],a["n"],a["u"]] for a in drin_],linien=[],gebaeude=[])); continue
        def passt(a): return any(a["s"]==h["strasse"] and ("nummern" not in h or a["n"] in h["nummern"]) and a["n"] not in h.get("ohne",[]) for h in pr["haeuser"])
        dabei=[(a,i) for a,i in zip(ADR,hof) if a["drin"] and passt(a)]; ids={i for a,i in dabei if a["fl"]>=30}-{None}; fremd={i for a,i in zip(ADR,hof) if i is not None and not passt(a)}-ids
        ids|={int(j) for i in ids for j in bt.query(G[i].buffer(.6)) if j not in fremd and G[j].distance(G[i])<.6}      # angebaute Teile ohne eigene Adresse
        namen={norm(st) for st in pr.get("strassen",[])}; quer=unary_union([q["g"] for q in seg if q["sub"]=="road" and q["name"] and norm(q["name"]) not in namen and q["cls"] not in("path","footway","steps","cycleway")]).buffer(9)      # Einmündungen aussparen
        kern=[G[i] for i in ids]; nah=unary_union(kern).buffer(38); li=[l for st in pr.get("strassen",[]) for q in seg if q["sub"]=="road" and norm(q["name"])==norm(st) for l in lines(q["g"].intersection(nah).intersection(box(*pr["bereich"]) if pr.get("bereich") else nah).difference(quer))]   # bereich: nur dieses Stück der Straße
        kern+=[l.buffer(4) for l in li]; mitte=unary_union(kern).buffer(14); kern+=[Point(a["x"],a["y"]).buffer(5) for a,i in dabei if i is None and mitte.contains(Point(a["x"],a["y"]))]
        R=pr.get("schluss",22); m=pr.get("rand",5); weg=unary_union([G[i] for i in fremd]); f=unary_union(kern).buffer(R).buffer(m-R).difference(weg.buffer(2))
        f=f.buffer(-3.5).buffer(7).buffer(-3.5); f=unary_union([f,unary_union([G[i] for i in ids]).buffer(2)]).buffer(3).buffer(-3).difference(weg.buffer(.8))
        f=unary_union([glatt(q) for q in polys(f) if q.area>250]).simplify(.25)
        out.append(dict(nr=pr["nr"],name=pr["name"],flaeche=f,adressen=[[a["s"],a["n"],a["u"]] for a,_ in dabei],linien=li,gebaeude=sorted(ids)))
    return out
if __name__=="__main__":
    f=sys.argv[1]; base=f[:-5]; C=json.load(open(f)); ADR=[a for a in json.load(open(base+"_adressen.json")) if not a["garten"]]
    xs=[a["x"] for a in ADR if a["drin"]]; ys=[a["y"] for a in ADR if a["drin"]]; ll=grad(min(xs),min(ys),max(xs),max(ys),150); G=[b["g"] for b in buildings(ll)]; seg=umbenennen(segments(ll),C)
    U=umrisse(C,ADR,G,seg)
    for u in U: print(u["nr"],u["name"],"| Teile:",len(polys(u["flaeche"])),"| Häuser:",len(u["adressen"]),"| Straße:",round(sum(l.length for l in u["linien"])),"m | Umriss",round(u["flaeche"].length),"m | Fläche",round(u["flaeche"].area),"m²")
    json.dump([dict(nr=u["nr"],name=u["name"],adressen=u["adressen"],umriss=[[[round(x,1),round(y,1)] for x,y in p.exterior.coords] for p in polys(u["flaeche"])]) for u in U],open(base+"_problemstellen.json","w"),ensure_ascii=False)
