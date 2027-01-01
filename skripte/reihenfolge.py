# Lage der Hausnummern in ihrem Abschnitt: Weg entlang der Straße (m), Straßenseite und welches Stück Straßenlinie links und
# rechts zu welcher Nummer gehört. Damit kann die Handy-Karte „bis Hausnummer 23 erledigt“ zeigen. Benutzt von webkarte.py.
import networkx as nx; from geo import *
from shapely.geometry import Point, LineString
from shapely.ops import substring
kn=lambda p:(round(p[0],1),round(p[1],1))
def gang(linien):
    """Linien eines Abschnitts in der Reihenfolge ablaufen: Stichwege, wo sie abzweigen, die lange Strecke zuletzt
    -> [(Beginn in m, Linie in Laufrichtung)]"""
    G=nx.MultiGraph(); out=[]; weg=0.0
    for l in lines(unary_union(linien)): G.add_edge(kn(l.coords[0]),kn(l.coords[-1]),laenge=l.length,g=l)
    for teil in sorted(nx.connected_components(G),key=lambda t:-sum(d["laenge"] for _,_,d in G.subgraph(t).edges(data=True))):
        fern=lambda k:(lambda d:max(sorted(d),key=d.get))(nx.single_source_dijkstra_path_length(G,k,weight="laenge")); a=fern(min(teil)); b=fern(a); lang=set(map(frozenset,zip(*(lambda w:(w,w[1:]))(nx.dijkstra_path(G,a,b,weight="laenge"))))) if a!=b else set()
        fertig=set()
        def lauf(k):
            nonlocal weg
            kanten=[(v,i,d) for _,v,i,d in G.edges(k,keys=True,data=True)]
            for v,i,d in sorted(kanten,key=lambda q:(frozenset((k,q[0])) in lang,q[2]["laenge"])):
                e=(frozenset((k,v)),i)
                if e in fertig: continue
                fertig.add(e); l=d["g"]; l=l if kn(l.coords[0])==k else LineString(list(l.coords)[::-1]); out.append((weg,l)); weg+=l.length; lauf(v)
        lauf(a)
    return out
def orte_an(g,P_):
    """g: Linien aus gang(), P_: Nummer -> Point; -> Nummer: (Weg, rechts?, Linie, Stelle auf der Linie)"""
    o={}
    for n in P_:
        k=min(range(len(g)),key=lambda i:g[i][1].distance(P_[n])); w,l=g[k]; t=l.project(P_[n]); p,q=l.interpolate(max(0,t-1)),l.interpolate(min(l.length,t+1)); links=(q.x-p.x)*(P_[n].y-p.y)-(q.y-p.y)*(P_[n].x-p.x)>0
        o[n]=(w+t,int(not links),k,t)
    return o
def stuecke(g,o,N,P_):
    """Jede Linie in Stücke teilen: welche Nummer aus N liegt links und rechts am nächsten?"""
    stk=[]
    for k,(w,l) in enumerate(g):
        hier=[n for n in N if o[n][2]==k]; m=max(1,int(round(l.length/3))); d=np.linspace(0,l.length,m+1); wahl=[]
        for a,b in zip(d,d[1:]):
            t=(a+b)/2; p=l.interpolate(t); nah=lambda s,weit: min((n for n in hier if o[n][1]==s and abs(o[n][3]-t)<=weit),key=lambda n:(abs(o[n][3]-t),n),default=None)
            li,re=nah(0,45),nah(1,45)
            if li is None and re is None: li=re=min(N,key=lambda n:(P_[n].distance(p),n))
            wahl.append((li if li is not None else re,re if re is not None else li))
        a=0; t=[]
        for i in range(1,m+1):
            if i==m or wahl[i]!=wahl[a]: t.append((substring(l,d[a],d[i]).simplify(.4),*wahl[a])); a=i
        stk.append(t)
    return stk
def lage(z,nr,abseits=()):
    """z: Abschnitt (nummern, linien), nr: Nummer -> (x,y); liefert je Nummer Weg und Seite und die Straßenstücke mit linker und rechter Nummer
    abseits: Nummern an einem Stichweg, sie zählen nicht als Nachbarn der Straßenstücke"""
    N=z["nummern"]
    if not z["linien"]: return {n:(10*i,n%2) for i,n in enumerate(N)},[]
    g=gang([LineString(l) for l in z["linien"]]); P_={n:Point(nr[n]) for n in N}
    o=orte_an(g,P_)
    if len(N)>2 and np.corrcoef(np.argsort(np.argsort(N)),np.argsort(np.argsort([o[n][0] for n in N])))[0,1]<0:       # Laufrichtung: mit den Hausnummern aufwärts
        ges=sum(l.length for _,l in g); g=[(ges-w-l.length,LineString(list(l.coords)[::-1])) for w,l in g][::-1]; o=orte_an(g,P_)
    stk=stuecke(g,o,[n for n in N if n not in abseits] or N,P_)
    # Seite: gerade/ungerade, wenn das zur Lage passt (sicherer bei Häusern in zweiter Reihe), sonst links/rechts
    gl=np.mean([o[n][1]==n%2 for n in N]); seite=(lambda n:n%2) if max(gl,1-gl)>=.75 else (lambda n:o[n][1])
    weg={n:round(o[n][0]) for n in N}
    for g_ in (0,1):                                                               # Nachbarn auf einer Seite, die kaum auseinanderliegen: nach Hausnummer
        l=sorted((n for n in N if int(seite(n))==g_),key=lambda n:(weg[n],n))
        for _ in l:
            for i in range(len(l)-1):
                a,b=l[i:i+2]
                if a>b and weg[b]-weg[a]<10: weg[a],weg[b]=weg[b],weg[a]; l[i:i+2]=[b,a]
    return {n:(weg[n],int(seite(n))) for n in N},stk
