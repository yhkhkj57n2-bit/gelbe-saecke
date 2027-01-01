# Straßen eines Bezirks in Abschnitte teilen (von Einmündung zu Einmündung), jede Hausnummer gehört zu genau einem Abschnitt
# Aufruf: python abschnitte.py ../bezirke/6_west.json  -> 6_west_abschnitte.json
import sys, json; from geo import *
from shapely.geometry import Polygon, Point, box
from shapely.ops import substring, linemerge
from problemstellen import umbenennen
MIN,MAX=6,26; SCHMAL={"path","footway","steps","cycleway","bridleway"}
def teile(S,seg,innen):
    """Linien einer Straße an den Einmündungen anderer benannter Straßen schneiden; innen: Bezirk mit etwas Rand"""
    gl=[q["g"].intersection(innen) for q in seg if q["nn"]==S and q["subclass"] not in("sidewalk","crosswalk")]; gl=[l for g in gl for l in lines(g)]
    if not gl: return []
    u=unary_union(gl); um=box(*u.buffer(2).bounds); andere=unary_union([q["g"] for q in seg if q["nn"] and q["nn"]!=S and q["cls"] not in SCHMAL|{"track"} and q["g"].intersects(um)]); m=linemerge(u) if u.geom_type!="LineString" else u; out=[]
    for l in lines(m):
        x=l.intersection(andere.buffer(.4)); pk=[g.centroid for g in ([x] if x.geom_type!="GeometryCollection" and not hasattr(x,"geoms") else x.geoms)] if not x.is_empty else []
        d=sorted({round(l.project(p),1) for p in pk if 12<l.project(p)<l.length-12}); d=[0]+[v for i,v in enumerate(d) if i==0 or v-d[i-1]>15]+[l.length]
        out+=[substring(l,a,b) for a,b in zip(d,d[1:]) if b-a>1]
    return out
def haufen(punkte,abstand):
    """Punkte (dict Nummer -> xy) zu Gruppen zusammenfassen, deren Nachbarn höchstens `abstand` Meter entfernt sind"""
    rest=set(punkte); out=[]
    while rest:
        g=[rest.pop()]; neu=set(g)
        while neu: neu={n for n in rest if min(np.hypot(*(punkte[n]-punkte[m])) for m in g)<=abstand}; g+=neu; rest-=neu
        out.append(sorted(g))
    return sorted(out)
def trenne(z,gruppen,nr):
    """Einen Abschnitt in Häusergruppen teilen; jedes Stück Straße geht an die Gruppe mit dem nächsten Haus"""
    P_=[(i,Point(nr[n])) for i,g in enumerate(gruppen) for n in g]; teil=collections.defaultdict(list)
    for l in z["linien"]:
        n=max(1,int(round(l.length/4))); d=np.linspace(0,l.length,n+1); w=[min(P_,key=lambda q:q[1].distance(l.interpolate((a+b)/2)))[0] for a,b in zip(d,d[1:])]; a=0
        for i in range(1,n+1):
            if i==n or w[i]!=w[a]: teil[w[a]].append(substring(l,d[a],d[i])); a=i
    return [dict(strasse=z["strasse"],nummern=g,linien=teil[i]) for i,g in enumerate(gruppen)]
def abschnitte(ADR,seg,grenze,einzeln=(),umziehen=()):
    """einzeln: Häusergruppen, die immer ein eigener Abschnitt sind (Bezirksdatei: abschnitte_trennen)
    umziehen: Häuser, die zum Abschnitt eines anderen Hauses gehören, weil man nur von dort hinkommt (Bezirksdatei: abschnitte_umziehen)"""
    innen=grenze.buffer(12); seg=[{**q,"nn":norm(q["name"])} for q in seg if q["sub"]=="road" and q["g"].intersects(innen)]; nach=collections.defaultdict(lambda:collections.defaultdict(list))
    for a in ADR:
        if a["drin"] and not a["garten"]: nach[a["s"]][a["n"]].append(a)
    out=[]
    for S in sorted(nach):
        nr={n:np.mean([(a["x"],a["y"]) for a in ([z for z in v if not z["u"]] or v)],0) for n,v in nach[S].items()}; T=teile(norm(S),seg,innen)
        stk=[dict(g=[t],n=[]) for t in T]; frei=[]
        for n,p in nr.items():
            i=min(range(len(stk)),key=lambda i:stk[i]["g"][0].distance(Point(p)),default=None)
            if i is None or stk[i]["g"][0].distance(Point(p))>140: frei.append(n)
            else: stk[i]["n"].append(n)
        nah=lambda a,b: min(x.distance(y) for x in a["g"] for y in b["g"])<1.5
        while len(stk)>1:
            stk.sort(key=lambda z:len(z["n"])); k=stk[0]
            kand=next((z for z in stk if len(z["n"])<MIN and any(nah(z,y) for y in stk if y is not z)),None)
            if kand is None: break
            nb=sorted([y for y in stk if y is not kand and nah(kand,y)],key=lambda y:len(y["n"]))
            if kand["n"] and len(nb[0]["n"])+len(kand["n"])>MAX: kand["fest"]=1; stk=[z for z in stk if z is not kand]; out.append(dict(strasse=S,nummern=sorted(kand["n"]),linien=kand["g"])); continue
            nb[0]["g"]+=kand["g"]; nb[0]["n"]+=kand["n"]; stk=[z for z in stk if z is not kand]
        out+=[dict(strasse=S,nummern=sorted(z["n"]),linien=z["g"]) for z in stk if z["n"]]
        out+=[dict(strasse=S,nummern=g,linien=[]) for g in haufen({n:nr[n] for n in frei},125)] if frei else []      # Häuser ohne eigene Straßenlinie: nach Nähe gruppieren
        for z in [z for z in out if z["strasse"]==S]:
            fest=[sorted(set(e["nummern"])&set(z["nummern"])) for e in einzeln if e["strasse"]==S]; fest=[g for g in fest if g]; uebrig=set(z["nummern"])-{n for g in fest for n in g}
            gr=fest+(haufen({n:nr[n] for n in uebrig},190) if uebrig else [])
            if len(gr)>1: out.remove(z); out+=trenne(z,gr,nr)
    for u in umziehen:
        von,zu=(next(z for z in out if z["strasse"]==u["strasse"] and n in z["nummern"]) for n in (u["nummer"],u["zu"]))
        if von is not zu: von["nummern"].remove(u["nummer"]); zu["nummern"]=sorted(zu["nummern"]+[u["nummer"]])
        if von is not zu and not von["nummern"]: out.remove(von)
    out.sort(key=lambda z:(z["strasse"],z["nummern"][0]))
    return out
if __name__=="__main__":
    f=sys.argv[1]; base=f[:-5]; C=json.load(open(f)); ADR=json.load(open(base+"_adressen.json")); G=Polygon(json.load(open(base+"_grenze.json"))); seg=umbenennen(segments(grad(*G.bounds,60)),C)
    A=abschnitte(ADR,seg,G,C.get("abschnitte_trennen",[]),C.get("abschnitte_umziehen",[])); ziel=base+"_abschnitte.json"
    # Kennungen bleiben gleich, damit gespeicherte und verschickte Stände weiter passen: gleiche Straße, größte Überschneidung der Hausnummern
    alt=json.load(open(ziel)) if os.path.exists(ziel) else dict(naechste=0,abschnitte=[]); frei={z["id"]:z for z in alt["abschnitte"]}; naechste=alt["naechste"]
    for ueb,i,k in sorted(((len(set(z["nummern"])&set(q["nummern"])),i,k) for i,z in enumerate(A) for k,q in frei.items() if q["strasse"]==z["strasse"]),reverse=True):
        if ueb and "id" not in A[i] and k in frei: A[i]["id"]=k; del frei[k]
    for z in A:
        if "id" not in z: z["id"]=naechste; naechste+=1
    print(len(A),"Abschnitte,",sum(len(z["nummern"]) for z in A),"Hausnummern,",len({z["strasse"] for z in A}),"Straßen; neu:",sum(z["id"]>=alt["naechste"] for z in A),"| weggefallen:",len(frei))
    for z in A: print(f'{z["id"]:3d} {z["strasse"]:26s} {len(z["nummern"]):3d}  {" ".join(map(str,z["nummern"]))}'[:170],"|",round(sum(l.length for l in z["linien"])),"m")
    json.dump(dict(naechste=naechste,abschnitte=[dict(id=z["id"],strasse=z["strasse"],nummern=z["nummern"],linien=[[[round(x,1),round(y,1)] for x,y in l.coords] for l in z["linien"]]) for z in A]),open(ziel,"w"),ensure_ascii=False)
