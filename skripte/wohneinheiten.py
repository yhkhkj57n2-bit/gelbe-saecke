# Wohneinheiten je Hausnummer schätzen. Bekannt ist je 100-m-Feld aus dem Zensus 2022: wie viele Wohnungen es gibt und
# wie viele Gebäude 1, 2, 3–6, 7–12 oder mehr Wohnungen haben. Die größten Häuser im Feld bekommen die größten Klassen.
# Aufruf: python wohneinheiten.py ../bezirke/6_west.json  -> 6_west_wohneinheiten.json (je Straße und Nummer), 6_west_zahlen.json
import sys, json; from geo import *
from shapely import STRtree
from shapely.geometry import Point
# Klasse: Spalten der Wohnungen nach Gebäudegröße (z22_dbs), kleinste und größte Zahl je Gebäude
KLASSEN=[((1,2,3),1,1),((4,5,6),2,2),((7,),3,6),((8,),7,12),((9,),13,200)]
KEIN={"industrial","commercial","retail","school","kindergarten","church","chapel","shed","garage","garages","carport","roof","service","transformer_tower","government","office","warehouse","barn","greenhouse","sports_centre","sports_hall","hospital","civic","public","allotment_house","hut","supermarket","parking","university","college","library"}
GESCH=dict(apartments=3); ORTE={"residential","commercial","industrial","retail","school","kindergarten","university","allotments","cemetery"}
MISCH={"commercial","retail","government","office","civic","public"}      # Innenstadt: laut Karte Büro oder Laden, oft mit Wohnungen darüber
WOHN={"house","detached","semidetached_house","terrace","apartments","residential","bungalow","farm","dormitory"}
def haeuser(A,misch=False):
    """Adressen zu Häusern zusammenfassen (gleiche Hauptnummer im selben Gebäude) -> [Adressliste, Geschossfläche, vermutlich bewohnt]; misch: nur Büro- und Geschäftshäuser"""
    xs=[a["x"] for a in A]; ys=[a["y"] for a in A]; ll=grad(min(xs),min(ys),max(xs),max(ys),100); bld=buildings(ll); bt=STRtree([q["g"] for q in bld]); H=collections.defaultdict(list)
    art=collections.defaultdict(list); [art[r["class"]].append(P(from_wkb(r["geometry"]))) for r in load("land_use",ll) if r["class"] in ORTE]; art={k:unary_union(v) for k,v in art.items()}
    for i,a in enumerate(A):
        p=Point(a["x"],a["y"]); j=[k for k in bt.query(p.buffer(6)) if bld[k]["g"].distance(p)<=6]
        if j: H[(min(j,key=lambda k:bld[k]["g"].distance(p)),a["s"],a["n"])].append(i)
    n=collections.Counter(k[0] for k in H); aus=[]                                  # Reihenhäuser als ein Umriss: Fläche teilen
    for (g,_,_),I in H.items():
        q=bld[g]; f=q["floors"] or (max(1,round(q["height"]/3.1)) if q["height"] else GESCH.get(q["cls"],2)); fl=q["g"].area
        if (q["cls"] not in MISCH or fl<60) if misch else (q["cls"] in KEIN or fl<40): continue
        m=q["g"].representative_point(); wo={k for k,v in art.items() if v.contains(m)}
        bewohnt=fl/n[g]>=30 and "allotments" not in wo if q["cls"] in WOHN else not q["cls"] and ("residential" in wo and fl>=50 or not wo and 60<=fl<=250)
        aus.append((I,min(fl,1500)*min(f,12)/n[g],bewohnt))
    return aus
def ganze(werte,summe):
    """auf ganze Zahlen runden, sodass die Summe stimmt (größte Reste zuerst)"""
    r=[int(v+1e-9) for v in werte]; offen=int(round(summe))-sum(r)
    for i in sorted(range(len(r)),key=lambda i:r[i]-werte[i])[:max(0,offen)]: r[i]+=1
    return r
def verteile(H,wohnungen,gebaeude):
    """H: [(Geschossfläche, Wohnhaus?)] im Feld; wohnungen/gebaeude: Zahl je Klasse -> Wohnungen je Haus"""
    summe=sum(wohnungen); aus=[0.0]*len(H)
    if summe<=0: return [1 if w else 0 for _,w in H]                                 # Zensus nennt unter 3 Wohnungen nicht
    o=sorted(range(len(H)),key=lambda i:-H[i][0]); g=[int(round(x)) for x in gebaeude]
    if sum(g)>len(o):                                                               # weniger Häuser als Gebäude: überall gleich kürzen
        g=ganze([x*len(o)/sum(g) for x in g],len(o))
    k=0
    for c in (4,3,2,1,0):
        teil=o[k:k+g[c]]; k+=g[c]
        if not teil: continue
        _,lo,hi=KLASSEN[c]; d=wohnungen[c] or lo*len(teil); vs=sum(H[i][0] for i in teil)
        for i in teil: aus[i]=min(hi,max(lo,d*H[i][0]/vs))
    for i in o[k:]: aus[i]=1.0 if H[i][1] or H[i][0]>=110 else 0.0
    fest=[1.0 if v else 0.0 for v in aus]; N=sum(fest); mehr=sum(aus)-N                # mindestens eine Wohnung je Wohnhaus, der Rest wird angepasst
    if not N: return ganze([summe/len(H)]*len(H),summe) if H else []
    if summe<=N or not mehr: return [int(v) for v in fest] if summe<=N else ganze([v*summe/N for v in fest],summe)
    return ganze([a+(v-a)*(summe-N)/mehr for v,a in zip(aus,fest)],summe)
if __name__=="__main__":
    base=sys.argv[1][:-5]; A=json.load(open(base+"_adressen.json")); to=Transformer.from_crs(25832,3035,always_xy=True)
    X,Y=to.transform(np.array([a["x"] for a in A]),np.array([a["y"] for a in A])); cell=[(int(x//100*100+50),int(y//100*100+50)) for x,y in zip(X,Y)]
    b=(min(c[0] for c in cell),max(c[0] for c in cell),min(c[1] for c in cell),max(c[1] for c in cell))
    def zellen(f):
        t=pq.read_table(os.path.join(DATEN,f+".parquet"),filters=[("x",">=",b[0]),("x","<=",b[1]),("y",">=",b[2]),("y","<=",b[3])]); return collections.Counter({(int(x),int(y)):float(v) for x,y,v in zip(t["x"].to_numpy(),t["y"].to_numpy(),t["value"].fill_null(0).to_numpy())})
    W=[sum((zellen(f"z22_dbs_{i}") for i in s),collections.Counter()) for s,_,_ in KLASSEN]; ANDERE=zellen("z22_dbs_10"); HH=zellen("z22_households_0"); G=[zellen(f"z22_bd_{i}") for i in range(1,6)]; HS=haeuser(A)
    # Felder mit Wohnungen, aber ohne Adresse in der Liste, gibt es am Rand; sie gehören zu anderen Bezirken
    felder=collections.defaultdict(list); [felder[cell[h[0][0]]].append(h) for h in HS]; ersatz=collections.defaultdict(list); [ersatz[cell[h[0][0]]].append(h) for h in (haeuser(A,True) if json.load(open(sys.argv[1])).get("gemischt") else [])]; we=[0]*len(A); fehlt=0
    for c in set(cell)|set(felder):
        w=[W[k][c] for k in range(5)]; g=[G[k][c] for k in range(5)]; h=felder.get(c,[])
        if ANDERE[c]: s=sum(w); w=[v*(1+ANDERE[c]/s) for v in w] if s else [0,0,ANDERE[c],0,0]
        if not h and sum(w): h=ersatz.get(c,[])                                       # laut Zensus wird hier gewohnt: dann eben in den Geschäftshäusern
        if not h: fehlt+=sum(w); continue
        if not sum(w) and HH[c]: w=[HH[c],0,0,0,0]                                     # Wohnungen nicht veröffentlicht, Haushalte schon
        for (I,_,_),v in zip(h,verteile([(v,wo) for _,v,wo in h],w,g)): we[I[0]]=v
    print("Wohnungen in Feldern ohne erkanntes Haus:",round(fehlt))
    D=[(a,v) for a,v in zip(A,we) if a["drin"] and not a["garten"]]; J=collections.defaultdict(collections.Counter)
    for a,v in D: J[a["s"]][str(a["n"])]+=v
    json.dump({s:dict(sorted(n.items(),key=lambda z:int(z[0]))) for s,n in sorted(J.items())},open(base+"_wohneinheiten.json","w"),ensure_ascii=False,indent=0)
    Z=dict(hausnummern=len({(a["s"],a["n"]) for a,_ in D}),adressen=len(D),wohneinheiten=sum(v for _,v in D)); json.dump(Z,open(base+"_zahlen.json","w")); print(Z)
