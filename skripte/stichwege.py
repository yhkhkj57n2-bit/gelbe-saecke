# Kleine Stichwege ohne eigenen Straßennamen und die Häuser, die nur über sie zu erreichen sind. Auf der Handy-Karte lassen sie sich damit
# eigens markieren, statt beim Vorbeiwischen auf der Hauptstraße als erledigt zu gelten. Benutzt von webkarte.py.
import networkx as nx; from geo import *
from shapely.geometry import LineString, Point
from shapely.ops import substring
from shapely.strtree import STRtree
from reihenfolge import gang, orte_an, stuecke, kn
AB_WEIT,ANTEIL,HOECHSTENS,TIEF=24,.6,45,14           # Haus mindestens so weit von seiner Straße weg, höchstens dieser Anteil davon zum Stichweg, höchstens so weit dorthin, mindestens so weit im Stichweg (m)
def stichwege(AB,mitte,wege,grenze):
    """AB: Abschnitte, mitte: (Straße, Nummer) -> (x,y), wege: Linien der Straßen und Zufahrten -> [{"haeuser": [(Straße, Nummer)], "stuecke": [[(Linie, links, rechts)]]}]"""
    haupt=unary_union([LineString(l) for z in AB for l in z["linien"]]); rest=[l for l in lines(unary_union([w.intersection(grenze.buffer(20)) for w in wege]).difference(haupt.buffer(1))) if l.length>.5]
    G=nx.MultiGraph(); K=[]
    def kante(l): a,b=kn(l.coords[0]),kn(l.coords[-1]); i=G.add_edge(a,b,laenge=l.length,g=l,nr=len(K)); K.append((a,b,i,l))
    for l in lines(unary_union(rest)): kante(l)
    an=set()
    for k in list(G):                                                       # bis auf die Mitte der Hauptstraße verlängern
        p=Point(k); d=haupt.distance(p)
        if d<1.3:
            q=haupt.interpolate(haupt.project(p)) if haupt.geom_type=="LineString" else min((l.interpolate(l.project(p)) for l in lines(haupt)),key=p.distance)
            if p.distance(q)>.05 and kn(q.coords[0])!=k: kante(LineString([k,q.coords[0]])); an.add(kn(q.coords[0]))
            else: an.add(k)
    if not K: return []
    weit,wurzel=nx.multi_source_dijkstra(G,an,weight="laenge") if an else ({},{}); baum=STRtree([l for *_,l in K]); je=collections.defaultdict(dict)
    for z in AB:
        eigen=unary_union([LineString(l) for l in z["linien"]]) if z["linien"] else None
        for n in z["nummern"]:
            p=Point(mitte[z["strasse"],n]); d=(eigen if eigen is not None else haupt).distance(p)
            if d<AB_WEIT: continue
            i=int(baum.nearest(p)); a,b,_,l=K[i]; s=l.distance(p)
            if s>min(HOECHSTENS,d*ANTEIL): continue
            t=l.project(p); vorn=weit.get(a,1e9)+t; hinten=weit.get(b,1e9)+l.length-t; w=min(vorn,hinten)
            if w<TIEF: continue
            if w<300:
                start=wurzel[a if vorn<=hinten else b][0]
                if eigen is not None and eigen.distance(Point(start))>60: continue        # Zufahrt von einer ganz anderen Straße her
            elif eigen is not None: continue
            je[i][z["strasse"],n]=(t,w,vorn<=hinten)
    # Nur die Wege behalten, die zu einem Haus führen; hinter dem letzten Haus höchstens noch ein kurzes Stück
    teile=[]; ganz=set()
    for i,h in je.items():
        a,b,_,l=K[i]; fern=any(w>=300 for _,w,_ in h.values())
        for t,w,vorn in h.values():
            if w<300:
                pfad=wurzel[a if vorn else b]
                for x,y in zip(pfad,pfad[1:]): ganz.add(min((d["laenge"],d["nr"]) for d in G[x][y].values())[1])
        if fern: u,o=min(t for t,_,_ in h.values()),max(t for t,_,_ in h.values()); teile.append((i,max(0,u-12),min(l.length,o+12))); continue
        v=[t for t,_,vorn in h.values() if vorn]; r=[t for t,_,vorn in h.values() if not vorn]
        if v: o=max(v); teile.append((i,0,l.length if l.length-o<25 else o+8))
        if r: u=min(r); teile.append((i,0 if u<25 else u-8,l.length))
    linien=[K[i][3] for i in ganz]+[substring(K[i][3],u,o) for i,u,o in teile if i not in ganz and o-u>.5]
    N=nx.Graph(); netz=lines(unary_union(linien)); [N.add_edge(kn(l.coords[0]),kn(l.coords[-1])) for l in netz]; aus=[]
    for c in sorted(nx.connected_components(N),key=min):
        g=gang([l for l in netz if kn(l.coords[0]) in c]); aus.append((g,unary_union([l for _,l in g]),{}))
    for h in je.values():
        for k in h: p=Point(mitte[k]); min(aus,key=lambda q:q[1].distance(p))[2][k]=p          # jedes Haus an genau einen Stichweg
    return [dict(haeuser=list(P_),stuecke=stuecke(g,orte_an(g,P_),list(P_),P_)) for g,_,P_ in aus if P_]
