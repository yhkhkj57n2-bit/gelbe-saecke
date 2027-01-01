# Druckkarte eines Bezirks: zwei A4-Blätter quer, zusammengeklebt eine A3-Karte hoch.
# Breite Bezirke (Bezirksdatei: karte.blatt = "nebeneinander"): zwei A4-Blätter hoch nebeneinander, zusammengeklebt eine A3-Karte quer.
# Kleine Orte ("einzeln" = hoch, "einzeln quer"): ein A4-Blatt ohne Kleben.
# Aufruf: python karte.py ../bezirke/6_west.json ../ausgabe/NAME   -> NAME.html (dann drucken.js -> PDF)
import sys, json, math, html; from geo import *
import cv2, shapely
from problemstellen import umbenennen
from shapely.geometry import Polygon, Point, LineString, box
from shapely.affinity import affine_transform
from shapely.ops import substring, linemerge as _lm
linemerge=lambda g: (lambda u: u if u.geom_type=='LineString' else _lm(u))(unary_union(g) if isinstance(g,list) else g)
from PIL import ImageFont
cfgf,OUT=sys.argv[1:3]; C=json.load(open(cfgf)); base=cfgf[:-5]; HIER=os.path.dirname(os.path.abspath(__file__))
PST=json.load(open(base+"_problemstellen.json")); grenze=Polygon(json.load(open(base+"_grenze.json"))); ADR=json.load(open(base+"_adressen.json"))
QUER=C["karte"].get("blatt")=="nebeneinander"
EINZELN=str(C["karte"].get("blatt")).startswith("einzeln")
(BW,BH),RAND,NAHT,UEB=((283.0,196.0) if "quer" in C["karte"]["blatt"] else (196.0,283.0)) if EINZELN else (387.0,283.0) if QUER else (283.0,387.0),7.0,191.0,5.0        # Kartenfläche gesamt, Blattrand, Naht (y, bei QUER x), Überlappung – alles mm
PXM=10; RW,RH=int(BW*PXM),int(BH*PXM)
_f={}
def F(w): 
    if w not in _f: _f[w]=ImageFont.truetype(f"{HIER}/schrift/roboto-condensed-latin-{w}-normal.ttf",400)
    return _f[w]
tw=lambda t,fs,w=700: F(w).getlength(t)/400*fs
esc=html.escape
hart=np.zeros((RH,RW),np.uint8)       # belegt: hier darf keine Schrift mehr hin
def ipx(c): return np.round(np.asarray(c)[:,:2]*PXM).astype(np.int32)
def belege(g,arr=None,v=1):
    for p in polys(g):
        if p.interiors:                # Ring (rundum sichtbare Bezirksgrenze): nur die Linie selbst sperren, nicht das Innere
            m=np.zeros((RH,RW),np.uint8); cv2.fillPoly(m,[ipx(p.exterior.coords)],1); cv2.fillPoly(m,[ipx(i.coords) for i in p.interiors],0); (hart if arr is None else arr)[m>0]=v
        else: cv2.fillPoly(hart if arr is None else arr,[ipx(p.exterior.coords)],v)
def anteil(arr,p):
    x0,y0,x1,y1=[int(v) for v in (p.bounds[0]*PXM-1,p.bounds[1]*PXM-1,p.bounds[2]*PXM+2,p.bounds[3]*PXM+2)]
    if x0<0 or y0<0 or x1>RW or y1>RH: return 1.0
    m=np.zeros((y1-y0,x1-x0),np.uint8); cv2.fillPoly(m,[ipx(p.exterior.coords)-[x0,y0]],1); s=int(m.sum()); return float((arr[y0:y1,x0:x1][m>0]>0).sum())/max(s,1)
E=[]                                   # (Ebene, ymin, ymax, svg); bei QUER xmin, xmax
def add(l,y0,y1,s): E.append((l,y0,y1,s))
def pts(c): return " ".join(f"{p[0]:.2f},{p[1]:.2f}" for p in c)
def dpath(g): return "".join("M"+pts(q.exterior.coords).replace(" ","L")+"Z"+"".join("M"+pts(i.coords).replace(" ","L")+"Z" for i in q.interiors) for q in polys(g))
ORD=["path","footway","bridleway","steps","cycleway","track","service","unknown","pedestrian","living_street","unclassified","residential","tertiary","secondary","primary","trunk"]
BREIT=dict(trunk=3.3,primary=2.9,secondary=2.6,tertiary=2.5,residential=2.0,unclassified=1.9,living_street=1.8,pedestrian=1.6,unknown=1.0,service=1.1,track=0.75,cycleway=.45,footway=.32,path=.32,bridleway=.32,steps=.5)
nid=[0]; bericht={}
def abb(K,rect):
    X,Y,Wd,Ht=rect; k=1000/K["massstab"]; t=math.radians(K["drehung"]); c,s=math.cos(t),math.sin(t); e0,n0=K["mitte"]; cx,cy=X+Wd/2,Y+Ht/2
    M=[c*k,s*k,s*k,-c*k,cx-k*(c*e0+s*n0),cy-k*(s*e0-c*n0)]; return (lambda g: affine_transform(g,M)),(lambda x,y:((x-cx)/k*c+(y-cy)/k*s+e0,(x-cx)/k*s-(y-cy)/k*c+n0)),k
def hinweistafel(fr_,X_,Y_,txt,fs,li,ebene,pfeil=None):
    w=tw(txt,fs,600)+6; q_=box(X_,Y_-2.1,X_+w,Y_+2.1); belege(q_)
    pf={"li":f'<path d="M1.2,0 l2.2,-1.1 v2.2Z" fill="#7a1010"/>',"re":f'<path d="M{w-1.2:.2f},0 l-2.2,-1.1 v2.2Z" fill="#7a1010"/>',"un":f'<path d="M2.4,1.1 l-1.2,-2.2 h2.4Z" fill="#7a1010"/>'}[pfeil or ("li" if li else "re")]
    add(ebene,Y_-4,Y_+4,f'<g transform="translate({X_:.2f},{Y_:.2f})"><rect x="0" y="-2.1" width="{w:.1f}" height="4.2" rx=".7" fill="#fff" stroke="#7a1010" stroke-width=".25"/>{pf}<text x="{1.4 if (pfeil or ("li" if li else "re"))=="re" else 4.4}" y=".9" font-size="{fs}" font-weight="600" fill="#7a1010">{esc(txt)}</text></g>')
def randhinweise(i,fr_,T_,ms,hn):
    """Häuser, die in keinem Kartenfenster liegen: Tafel am Rand der näheren Karte, wo ihre Straße das Blatt verlässt"""
    tafeln=[]; sg=segments(grad(*grenze.bounds,200)) if any(k_[0]==i for k_ in WEIT) else []
    for (i_,n),v0 in WEIT.items():
        if i_!=i: continue
        v=[(a,T_(Point(a["x"],a["y"]))) for a in v0]; pm=Point(sum(p.x for _,p in v)/len(v),sum(p.y for _,p in v)/len(v)); g=[T_(q["g"]) for q in sg if q["sub"]=="road" and norm(q["name"])==norm(n)]; x_=unary_union(g).intersection(fr_.exterior) if g else None
        z_=nearest_points(x_,pm)[0] if x_ is not None and not x_.is_empty else nearest_points(fr_,pm)[0]; t_=f'{n.replace("straße","str.")} {", ".join(str(k_) for k_ in sorted({a["n"] for a,_ in v}))}'; m_=z_.distance(pm)*ms/1000
        f_=next((q for q in tafeln if q[0].distance(z_)<14),None)
        if f_: f_[1].append(t_); f_[2]=max(f_[2],m_)
        else: tafeln.append([z_,[t_],m_])
    X0_,Y0_,X1_,Y1_=fr_.bounds
    for z_,ts,m_ in tafeln:
        txt=" · ".join(ts)+f" ({max(10,round(m_/10)*10)} m weiter)"; fs=2.6 if i==0 else 2.3; w=tw(txt,fs,600)+6; best=None; li=z_.x<(X0_+X1_)/2
        for dy in np.arange(-30,30.1,.5):
            for dx in (0,1,3):
                X_=min(max(z_.x+(dx if li else -dx-w),X0_+1),X1_-w-1); Y_=min(max(z_.y+dy,Y0_+3),Y1_-3); q_=box(X_-.6,Y_-2.9,X_+w+.6,Y_+2.9); ko=abs(dy)*.6+dx+60*anteil(hart,q_)+45*anteil(hn,q_)
                if best is None or ko<best[0]: best=(ko,X_,Y_)
        hinweistafel(fr_,best[1],best[2],txt,fs,li,"kasten" if i==0 else f"nkasten{i}")
def zeigen(pr):
    """In welchen Karten wird die Umrandung gezeichnet? Überall, wo ein ordentliches Stück davon zu sehen ist."""
    u=[Polygon(q) for q in pr["umriss"]]; an=[]
    for f_,T_,ms in fen:
        sicht=0
        for q in u: g=T_(q); fl=g.intersection(f_).difference(unary_union(KB) if f_ is fen[0][0] else Point(-99,-99)).area/g.area; sicht=max(sicht,fl)
        an.append(sicht)
    return {i for i,v in enumerate(an) if v>.35 or v==max(an)}
def zeichne(K,rect,nr_=0,schon_da=frozenset()):
    """K: mitte, drehung (Grad im Uhrzeigersinn), massstab; rect: x,y,w,h in mm auf dem Gesamtblatt"""
    haupt=nr_==0; X,Y,Wd,Ht=rect; k=1000/K["massstab"]; t=math.radians(K["drehung"]); c,s=math.cos(t),math.sin(t); e0,n0=K["mitte"]; cx,cy=X+Wd/2,Y+Ht/2
    M=[c*k,s*k,s*k,-c*k,cx-k*(c*e0+s*n0),cy-k*(s*e0-c*n0)]; T=lambda g: affine_transform(g,M)
    inv=lambda x,y:((x-cx)/k*c+(y-cy)/k*s+e0,(x-cx)/k*s-(y-cy)/k*c+n0)
    fr=box(X,Y,X+Wd,Y+Ht); clip="h" if haupt else "n"; ecken=[inv(x,y) for x in(X,X+Wd) for y in(Y,Y+Ht)]
    ll=grad(min(p[0] for p in ecken),min(p[1] for p in ecken),max(p[0] for p in ecken),max(p[1] for p in ecken),30); f=1.0 if haupt else .8
    L=(lambda n:("" if haupt else f"n{nr_}_")+n)
    def drauf(l,g,svg): b=g.bounds; add(L(l),b[0 if QUER else 1]-2,b[2 if QUER else 3]+2,svg)
    gr=T(grenze); inn=gr.intersection(fr)
    # Flächen
    for name,flt,col in (("land",lambda r:r["subtype"]=="forest","#cfe0bd"),("land_use",lambda r:r["class"] in("grass","meadow","park","orchard","vineyard","village_green","garden","allotments","playground"),"#e6eed8"),("land_use",lambda r:r["class"]=="cemetery","#dfe6cf"),("land_use",lambda r:r["class"] in("pitch","track"),"#d9e8c4")):
        for r in load(name,ll):
            if flt(r):
                g=P(from_wkb(r["geometry"]))
                if "Polygon" in g.geom_type:
                    g=T(g).intersection(fr)
                    if not g.is_empty: drauf("flaeche",g,f'<path d="{dpath(g)}" fill="{col}" fill-rule="evenodd"/>')
    fluss=[]
    for r in load("water",ll):
        g=T(P(from_wkb(r["geometry"]))).intersection(fr.buffer(3))
        if g.is_empty: continue
        if "Polygon" in g.geom_type: drauf("flaeche",g,f'<path d="{dpath(g)}" fill="#a5cfe8" fill-rule="evenodd"/>')
        else:
            for l in lines(g):
                w=.9 if r["class"]=="river" else .45; drauf("flaeche",l,f'<polyline points="{pts(l.coords)}" fill="none" stroke="#7fb7d8" stroke-width="{w}" stroke-linejoin="round"/>'); fluss.append((name_(r),r["class"],l))
    # Gebäude
    B_=buildings(ll); bid=np.zeros((RH,RW),np.int32); G=[]
    for i,b in enumerate(B_):
        g=T(b["g"]); G.append(g)
        if not g.intersects(fr): continue
        kl=b["cls"] in KLEIN or b["g"].area<30
        drauf("haus",g,f'<path d="{dpath(g)}" fill="{"#eee8dd" if kl else "#dccfba"}" stroke="{"#c9bfae" if kl else "#94866f"}" stroke-width="{.08 if kl else .13}" fill-rule="evenodd"/>')
        if not kl:
            for p in polys(g): cv2.fillPoly(bid,[ipx(p.exterior.coords)],i+1)
    # Straßen
    seg=segments(ll); vis=[]
    seg=umbenennen(seg,C)
    for q in seg:
        g=T(q["g"]).intersection(fr.buffer(4))
        if not g.is_empty: vis.append((q,g))
    str_r=np.zeros((RH,RW),np.uint8)
    for ph in(0,1):
        for cl in ORD:
            for q,g in vis:
                if q["sub"]!="road" or (q["cls"] or "unknown")!=cl or q["subclass"] in("parking_aisle","sidewalk","crosswalk"): continue
                w=BREIT[cl]*f*(.62 if q["subclass"]=="driveway" else 1)
                for l in lines(g):
                    if cl in DUENN:
                        if ph==0: drauf("strasse",l,f'<polyline points="{pts(l.coords)}" fill="none" stroke="#a5764c" stroke-width="{w}" stroke-dasharray="{".35 .3" if cl=="steps" else "1 .55"}"/>')
                    else:
                        drauf("strasse",l,f'<polyline points="{pts(l.coords)}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="{("#857b6d" if ph==0 else ("#ffe08a" if cl in HAUPT else "#fff"))}" stroke-width="{(w+.32 if ph==0 else w):.2f}"/>')
                        if ph==1 and w>1.2: cv2.polylines(str_r,[ipx(l.coords)],False,1,int(w*PXM))
    for q,g in vis:
        if q["sub"]=="rail":
            for l in lines(g):
                drauf("strasse",l,f'<polyline points="{pts(l.coords)}" fill="none" stroke="#333" stroke-width="{.95*f}"/><polyline points="{pts(l.coords)}" fill="none" stroke="#fff" stroke-width="{.55*f}" stroke-dasharray="2.6 2.6"/>')
                belege(l.buffer(.4)) if cl else None
    # Nachbarbezirk blass, dann die Bezirksgrenze
    aus=fr.difference(gr)
    if not aus.is_empty: add(L("blass"),-9e9,9e9,f'<path d="{dpath(aus)}" fill="#fff" fill-opacity=".62" fill-rule="evenodd"/>')
    for g_,_ in STATT if haupt else []: add(L("blass"),-9e9,9e9,f'<path d="{dpath(g_)}" fill="#fff" fill-opacity=".72"/>')
    gl=[l for l in lines(gr.exterior.intersection(fr.buffer(5)))] if not gr.contains(fr) else []; 
    if len(gl)>1: gl=lines(linemerge(gl)) 
    GB=1.5*f
    for l in gl: drauf("grenze",l,f'<polyline points="{pts(l.coords)}" fill="none" stroke="#000" stroke-width="{GB:.2f}" stroke-linejoin="round" stroke-linecap="butt"/>'); belege(l.buffer(GB/2+.25))
    # Rand des Kartenfensters sperren
    rahmen=fr.buffer(.1).difference(fr.buffer(-.8)); [belege(p) for p in [box(X-.5,Y-.5,X+Wd+.5,Y+.8),box(X-.5,Y+Ht-.8,X+Wd+.5,Y+Ht+.5),box(X-.5,Y,X+.8,Y+Ht),box(X+Wd-.8,Y,X+Wd+.5,Y+Ht)]]
    hn=np.zeros((RH,RW),np.uint8); mein=[a for a in ADR if a["drin"] and not a["garten"] and not (haupt and a["s"] in NUR_AUS)]
    for a in mein:
        p=T(Point(a["x"],a["y"]))
        if fr.contains(p): cv2.circle(hn,(int(p.x*PXM),int(p.y*PXM)),11,1,-1)
    randhinweise(nr_,box(X,Y if haupt else Y+5.2,X+Wd,Y+Ht-(3.2 if haupt else 0)),T,K["massstab"],hn)
    for h_ in (C.get("hinweise",[]) if haupt else K.get("hinweise",[])): hinweistafel(fr,h_["x"],h_["y"],h_["text"],2.6 if haupt else 2.3,True,"kasten" if haupt else f"nkasten{nr_}",h_.get("pfeil","li"))
    # Problemstellen: rote Umrandung, Nummer sitzt auf der Linie
    um=[(pr,T(unary_union([Polygon(q) for q in pr["umriss"]]))) for pr in PST]; UB,rr=(.85,2.45) if haupt else (.75,2.2)
    sicht_=[(pr,g,[l for q in polys(g) for l in lines(q.exterior.intersection(fr))]) for pr,g in um if g.intersects(fr) and nr_ in zeigen(pr)]
    for pr,g,ls_ in sicht_:
        for q in polys(g): drauf("umriss",q,f'<path d="{dpath(q)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="{UB+.6}" stroke-linejoin="round"/><path d="{dpath(q)}" fill="none" stroke="#c1121f" stroke-width="{UB}" stroke-linejoin="round"/>')
    for pr,g,ls_ in sicht_:
        for q in polys(g):
            l_=q.exterior.intersection(fr.buffer(-1)); 
            if l_.length<min(18,.3*q.exterior.length): continue
            best=None; andere=[z for p2,g2,_ in sicht_ if p2 is not pr for z in [g2.boundary]]
            for ll_ in lines(linemerge(l_) if l_.geom_type!="LineString" else l_):
                for u in np.arange(0,ll_.length,1.0):
                    p=ll_.interpolate(u)
                    for d in (0,1.2,2.2):
                        n_=nearest_points(q.buffer(d+.01).exterior,p)[0] if d else p; z=n_.buffer(rr+.3)
                        if not fr.buffer(-1).contains(z) or anteil(hart,z)>0: continue
                        ko=3.2*anteil(hn,z)+1.1*anteil(bid>0,z)+1.0*anteil(str_r,z)+.1*d+sum(3 for a_ in andere if a_.distance(n_)<rr+.8)
                        if best is None or ko<best[0]: best=(ko,n_)
            if not best: print("KEIN PLATZ für Nummer",pr["nr"]); continue
            c_=best[1]; drauf("marke",c_.buffer(4),f'<circle cx="{c_.x:.2f}" cy="{c_.y:.2f}" r="{rr}" fill="#c1121f" stroke="#fff" stroke-width=".5"/><text x="{c_.x:.2f}" y="{c_.y+rr*.5:.2f}" font-size="{rr*1.42:.2f}" font-weight="700" fill="#fff" text-anchor="middle">{pr["nr"]}</text>'); belege(c_.buffer(rr+.3))
    for pr,g,ls_ in sicht_: [cv2.polylines(hart,[ipx(l.coords)],False,1,int(round((UB+.24)*PXM))) for l in ls_]
    frame=fr.buffer(-1.2)
    # Hausnummern: Rechenteil und Sammelnummern; die Sammelnummern kommen vor den Straßennamen, damit sie auf ihren Häusern stehen
    def nummer(txt,p,fs,col,wt,own,zwang,rmax):
        w,h=tw(txt,fs,wt)+.15,fs*.74; best=None; hw,hh=w/2*PXM,h/2*PXM
        st=[(0,0)]+[(r*math.cos(a),r*math.sin(a)) for r in np.arange(.4,rmax+.01,.4) for a in np.arange(0,2*math.pi,math.pi/8)]
        for dx,dy in st:
            x,y=(p.x+dx)*PXM,(p.y+dy)*PXM; a0,a1,b0,b1=int(y-hh),int(y+hh)+1,int(x-hw),int(x+hw)+1
            if a0<0 or b0<0 or a1>RH or b1>RW or hart[a0:a1,b0:b1].any(): continue
            z=bid[a0:a1,b0:b1]; fremd=((z>0)&(z!=own)).mean(); eigen=(z==own).mean() if own else 0
            ko=math.hypot(dx,dy)*.33+2.2*fremd-.5*eigen+.9*(str_r[a0:a1,b0:b1]>0).mean()
            if best is None or ko<best[0]: best=(ko,x/PXM,y/PXM)
        if best is None:
            if not zwang: return False
            best=(9,p.x,p.y); zwang_n.append(txt)
        _,x,y=best; z=box(x-w/2,y-h/2,x+w/2,y+h/2); belege(z)
        drauf("nummer",z,f'<text x="{x:.2f}" y="{y+fs*.355:.2f}" font-size="{fs}" font-weight="{wt}" text-anchor="middle" fill="{col}">{txt}</text>'); return True
    zwang_n=[]; nm=ns=hid=weg=0; F1,F2=(2.15,1.65) if haupt else (1.95,1.55)
    hier=[(a,T(Point(a["x"],a["y"]))) for a in ADR if not a["garten"]]; hier=[(a,p) for a,p in hier if frame.contains(p) and not (haupt and a["drin"] and a["s"] in NUR_AUS)]
    haupts={(a["s"],a["n"]):a for a,p in hier if not a["u"]}
    keep={(b["g"].centroid.x,b["g"].centroid.y):i for i,b in enumerate(B_)}
    bt=shapely.STRtree(G)
    def eigen(p):
        j=[i for i in bt.query(p.buffer(1.4)) if G[i].distance(p)<=1.4]; return (min(j,key=lambda i:G[i].distance(p))+1) if j else 0
    sicht=set(); offen=[]
    # Reihenhäuser, deren Nummern in diesem Maßstab aufeinander lägen: eine Sammelnummer ("250–260")
    for z_ in C.get("nummern_zusammen",[]):
        v=[(a,p) for a,p in hier if a["drin"] and not a["u"] and a["s"]==z_["strasse"] and a["n"] in z_["nummern"] and (a["s"],a["n"],a["u"]) not in schon_da and hart[int(p.y*PXM),int(p.x*PXM)]<9]
        if len(v)<3: continue
        mx_,my_=sum(p.x for _,p in v)/len(v),sum(p.y for _,p in v)/len(v); p=min((p for _,p in v),key=lambda p:math.hypot(p.x-mx_,p.y-my_)); ns_=sorted(a["n"] for a,_ in v)
        if nummer(f"{ns_[0]}–{ns_[-1]}",p,F1,"#111",600,eigen(p),False,5): nm+=len(v); sicht|={(a["s"],a["n"],a["u"]) for a,_ in v}
    hier=[(a,p) for a,p in hier if (a["s"],a["n"],a["u"]) not in sicht]
    # Straßennamen
    ausser={norm(a["s"]) for a in ADR if not a["drin"]}-{norm(a["s"]) for a in mein}
    names=collections.defaultdict(list); have={norm(a["s"]) for a in mein}
    for q,g in vis:
        if haupt and q["name"] in NUR_AUS: g=g.difference(inn.buffer(1))
        if q["sub"]=="road" and q["name"] and not g.is_empty and (q["cls"] not in DUENN|{"track"} or norm(q["name"]) in have): names[q["name"]].append(g)
    fehl=[]
    def setze(n,q,fs,innen):
        cc=list(q.coords); 
        if cc[0][0]>cc[-1][0]+.01 or (abs(cc[0][0]-cc[-1][0])<=.01 and cc[0][1]<cc[-1][1]): cc=cc[::-1]
        nid[0]+=1; i=nid[0]; col,wt,hw=("#7a1010",700,.75) if innen else ("#6d6d6d",500,.6)
        drauf("name",q.buffer(2),f'<path id="s{i}" d="M{pts(cc).replace(" ","L")}" fill="none"/><text dy="{fs*.345:.2f}" font-size="{fs}" font-weight="{wt}" fill="{col}" stroke="#fff" stroke-width="{hw}" stroke-linejoin="round" paint-order="stroke" text-anchor="middle"><textPath href="#s{i}" startOffset="50%">{esc(n)}</textPath></text>')
        belege(q.buffer(fs*.46,cap_style="flat"))
    reihe=[]
    for n,gs in names.items():
        ges=unary_union(gs); m=linemerge(ges) if ges.geom_type!="LineString" else ges
        for innen in(True,False):
            g=m.intersection(inn.buffer(.8) if innen else frame.difference(gr.buffer(-.8)) ).intersection(frame); ls=[l for l in lines(g)]
            if ls and (not innen or norm(n) in have or (sum(l.length for l in ls)>25 and norm(n) not in ausser)): reihe.append((not innen,-sum(l.length for l in ls) if innen else 0,n,ls,innen))
    reihe.sort(key=lambda r:(r[0],r[1]))
    # kurze Straßen zuerst, damit sie überhaupt Platz finden
    reihe.sort(key=lambda r:(r[0],sum(l.length for l in r[3])/max(tw(r[2],2.6),1)>2.2,r[1]))
    drin_namen=set()
    for _,_,n,ls,innen in reihe:
        placed=[]; kurz=n.replace("straße","str.").replace("Straße","Str."); ges=sum(l.length for l in ls)
        for n_,fs in ([(n,2.9*f if f<1 else 2.9),(n,2.6*f if f<1 else 2.6),(n,2.35),(kurz,2.35),(n,2.1),(kurz,2.1)] if innen else [(n,2.2),(kurz,2.0)]):
            wt=700 if innen else 500; need=tw(n_,fs,wt)+1.0; cand=[]
            for l in ls:
                if l.length<need: continue
                for u in np.arange(need/2,l.length-need/2+.01,max(.8,l.length/90)):
                    q=substring(l,u-need/2,u+need/2).simplify(.25); a=np.array(q.coords); d=np.diff(a,axis=0); w=np.unwrap(np.arctan2(d[:,1],d[:,0])); b=float(np.abs(np.diff(w)).sum()) if len(w)>1 else 0
                    if b>1.0: continue
                    if fs>2.4 and b<=1.0 or fs<=2.4: cand.append((b*1.2+1.6*anteil(hn,q.buffer(fs*.4,cap_style="flat"))+.25*abs(u/l.length-.5),u,l,q))
            cand.sort(key=lambda z:z[0])
            for ko,u,l,q in cand:
                if any((abs(u-uu)<42 if ll_ is l else q.distance(z)<27) for z,uu,ll_ in placed) or anteil(hart,q.buffer(fs*.46,cap_style="flat"))>0: continue
                setze(n_,q,fs,innen); placed.append((q,u,l))
                if len(placed)>=(6 if innen else 1): break
            if placed: break
        if not placed and innen:                      # zu kurz: Name läuft über das Straßenende hinaus
            l=max(ls,key=lambda z:z.length); a=np.array(l.coords); m_=l.interpolate(.5,normalized=True); r=a[-1]-a[0]; r=r/max(np.hypot(*r),1e-6); best=None
            for n_,fs in ((n,2.35),(kurz,2.35),(kurz,2.1)):
                need=tw(n_,fs)+.8; nn=np.array([-r[1],r[0]])
                for sh in np.arange(-need*.75,need*.76,.6):
                    for q_ in (0,1.6,-1.6,2.6,-2.6):
                        ce=np.array([m_.x,m_.y])+r*sh+nn*q_; q=LineString([ce-r*need/2,ce+r*need/2]); z=q.buffer(fs*.46,cap_style="flat")
                        if not frame.contains(z) or anteil(hart,z)>0: continue
                        ko=abs(sh)*.05+abs(q_)*.12+2.5*anteil(hn,z)+.6*anteil(bid>0,z)
                        if best is None or ko<best[0]: best=(ko,n_,q,fs)
                if best: break
            if best: setze(best[1],best[2],best[3],True); placed.append((best[2],0,None))
        if innen: drin_namen.add(n) if placed else fehl.append(n)
    # Häusergruppen, deren Straße im Netz keinen Namen hat (Bläsiberg, Trottwiesen ...): Name frei daneben
    netz={norm(n) for n in drin_namen}; grp=collections.defaultdict(list)
    for a in mein:
        p=T(Point(a["x"],a["y"]))
        if norm(a["s"]) not in netz and frame.contains(p) and (a["s"],a["n"],a["u"]) not in schon_da: grp[re.sub(r"\s*\(.*?\)","",a["s"])].append(p)
    for n,ps in grp.items():
        cx_=sum(p.x for p in ps)/len(ps); cy_=sum(p.y for p in ps)/len(ps); best=None
        for zl,fs in (([n],2.15),(n.split(" ",1),2.15),(n.split(" ",1),1.9)):
            w=max(tw(z_,fs) for z_ in zl)+.4; h=fs*.8+(len(zl)-1)*fs*.95
            for r_ in np.arange(1.5,13,.7):
                for a in np.arange(0,2*math.pi,math.pi/10):
                    x,y=cx_+r_*math.cos(a)*1.3,cy_+r_*math.sin(a); z=box(x-w/2,y-h/2,x+w/2,y+h/2)
                    if not frame.contains(z) or anteil(hart,z)>0: continue
                    ko=r_*.12+2.5*anteil(hn,z)+.8*anteil(bid>0,z)+.8*anteil(str_r,z)
                    if best is None or ko<best[0]: best=(ko,x,y,z,zl,fs,h)
            if best: break
        if best:
            _,x,y,z,zl,fs,h=best; belege(z); drin_namen.add(n)
            drauf("name",z,"".join(f'<text x="{x:.2f}" y="{y-h/2+fs*.755+i_*fs*.95:.2f}" font-size="{fs}" font-weight="700" fill="#7a1010" stroke="#fff" stroke-width=".7" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">{esc(q_)}</text>' for i_,q_ in enumerate(zl)))
    # Gewässer und Orte (nur wenn Platz ist)
    for n in sorted({z[0] for z in fluss if z[0] and not z[0].startswith("NN-")}):
        m=linemerge(unary_union([z[2] for z in fluss if z[0]==n])); 
        for l in sorted(lines(m.intersection(frame)),key=lambda z:-z.length)[:3]:
            fs=2.3 if any(z[1]=="river" for z in fluss if z[0]==n) else 1.9; need=tw(n,fs,500)+1; done=False
            for u in np.arange(need/2,l.length-need/2,3):
                q=substring(l,u-need/2,u+need/2).simplify(.4); a=np.array(q.coords); d=np.diff(a,axis=0); w=np.unwrap(np.arctan2(d[:,1],d[:,0]))
                if (np.abs(np.diff(w)).sum() if len(w)>1 else 0)<.6 and anteil(hart,q.buffer(fs*.5,cap_style="flat"))==0 and anteil(hn,q.buffer(fs*.4,cap_style="flat"))<.05:
                    cc=list(q.coords); cc=cc if cc[0][0]<=cc[-1][0] else cc[::-1]; nid[0]+=1
                    drauf("name",q.buffer(2),f'<path id="s{nid[0]}" d="M{pts(cc).replace(" ","L")}" fill="none"/><text dy="{fs*.34:.2f}" font-size="{fs}" font-weight="500" fill="#1f6a94" stroke="#fff" stroke-width=".6" paint-order="stroke" text-anchor="middle"><textPath href="#s{nid[0]}" startOffset="50%">{esc(n)}</textPath></text>'); belege(q.buffer(fs*.5,cap_style="flat")); done=True; break
            if done: break
    # Hausnummern
    for a,p in sorted(hier,key=lambda z:(not z[0]["drin"],z[0]["u"] is not None,z[0]["neben"])):
        if hart[int(p.y*PXM),int(p.x*PXM)]>=9 or (a["s"],a["n"],a["u"]) in schon_da: continue
        own=eigen(p); t_=str(a["n"])+("/"+a["u"] if a["u"] else "")
        if a["drin"]:
            if not a["u"]: nummer(t_,p,F1,"#111",600,own,True,3.2); nm+=1
            else:
                m=haupts.get((a["s"],a["n"]))
                if m and (a["fl"]<45 or a["kl"] in KLEIN): hid+=1; continue
                if nummer(t_,p,F2,"#333",500,own,False,2.8) or (not a["neben"] and (nummer(t_,p,F2-.15,"#333",500,own,False,3.8) or nummer(t_,p,F2-.25,"#333",500,own,False,4.6))): ns+=1
                else: weg+=1; offen.append(a["s"]+" "+t_+(" (kein Gebäude)" if a["neben"] else ""))
            sicht.add((a["s"],a["n"],a["u"]))
        elif not a["u"] and grenze.distance(Point(a["x"],a["y"]))<45: nummer(t_,p,1.7,"#8b8b8b",400,own,False,1.6)
    # Orientierungspunkte
    schon=set()
    for n,g in orte(ll,B_,C):
        if n in schon: continue
        g=T(g).intersection(frame.intersection(inn))
        if g.is_empty: continue
        w_=n.split(" "); zeil=[n]
        if len(n)>16 and len(w_)>1: j=min(range(1,len(w_)),key=lambda j:abs(len(" ".join(w_[:j]))-len(" ".join(w_[j:])))); zeil=[" ".join(w_[:j])," ".join(w_[j:])]
        fs=1.95; w=max(tw(z,fs,500) for z in zeil)+.3; h=fs*.92*len(zeil); c0=g.representative_point(); best=None
        for r_ in np.arange(0,7,.7):
            for a in ([0] if r_==0 else np.arange(0,2*math.pi,math.pi/6)):
                x,y=c0.x+r_*math.cos(a),c0.y+r_*math.sin(a); z=box(x-w/2,y-h/2,x+w/2,y+h/2)
                if frame.contains(z) and anteil(hart,z)==0: best=(x,y,z); break
            if best: break
        if best:
            x,y,z=best; belege(z); schon.add(n)
            drauf("name",z,"".join(f'<text x="{x:.2f}" y="{y-h/2+fs*.8+i*fs*.92:.2f}" font-size="{fs}" font-weight="500" font-style="italic" fill="#4a4a4a" stroke="#fff" stroke-width=".5" paint-order="stroke" text-anchor="middle">{esc(q)}</text>' for i,q in enumerate(zeil)))
    bericht["haupt" if haupt else f"neben{nr_}"]=dict(hauptnummern=nm,unternummern=ns,nebengebaeude_ausgeblendet=hid,ohne_platz=offen,erzwungen=zwang_n,ohne_name=fehl,orte=sorted(schon))
    return sicht,T,k,drin_namen
# feste Kästen zuerst sperren
def naht():
    if EINZELN: return
    a=slice(int((NAHT-.55)*PXM),int((NAHT+.55)*PXM)); hart[(slice(None),a) if QUER else (a,slice(None))]=1
naht()
belege(box(0,BH-3.6,BW,BH)); K=C["karte"]; NKS=C.get("nebenkarten",[]); KA=C["kaesten"]
for q in KA.values(): belege(box(q[0]-.6,q[1]-.6,q[0]+q[2]+.6,q[1]+q[3]+.6),v=9)
for NK in NKS: r=NK["rahmen"]; belege(box(r[0]-.8,r[1]-.8,r[0]+r[2]+.8,r[1]+r[3]+.8),v=9)
NUR_AUS={s_ for NK in NKS for s_ in NK.get("statt",[])}; T_h=abb(K,(0,0,BW,BH))[0]; fen=[(box(1.2,1.2,BW-1.2,BH-1.2),T_h,K["massstab"])]
for NK in NKS: r=NK["rahmen"]; fen.append((box(r[0]+1.2,r[1]+5.2,r[0]+r[2]-1.2,r[1]+r[3]-1.2),abb(NK,tuple(r))[0],NK["massstab"]))
KB=[box(q[0],q[1],q[0]+q[2],q[1]+q[3]) for q in KA.values()]+[box(r[0],r[1],r[0]+r[2],r[1]+r[3]) for r in (NK["rahmen"] for NK in NKS)]; WEIT=collections.defaultdict(list); gezeigt=set()
# nebenkarten[].statt = [Straßen]: Diese Gegend ist in der Hauptkarte zu eng, Nummern und Namen stehen nur im Ausschnitt
STATT=[(T_h(unary_union([Point(a["x"],a["y"]).buffer(15) for a in ADR if a["drin"] and not a["garten"] and a["s"] in NK["statt"]]).buffer(22).buffer(-22).simplify(1.5)).intersection(T_h(grenze)).intersection(box(0,0,BW,BH)),NK["titel"].split(", Maßstab")[0]) for NK in NKS if NK.get("statt")]
for g_,_ in STATT: KB.append(g_); belege(g_,v=9)
for a in ADR:
    if a["drin"] and not a["garten"]:
        for i,(f_,T_,ms) in enumerate(fen):
            p=T_(Point(a["x"],a["y"])); 
            if f_.contains(p) and not (i==0 and any(q.contains(p) for q in KB)): gezeigt.add((a["s"],a["n"]))
for a in ADR:
    if a["drin"] and not a["garten"] and not a["u"] and (a["s"],a["n"]) not in gezeigt:
        q=Point(a["x"],a["y"]); i=min(range(len(fen)),key=lambda i:fen[i][0].distance(fen[i][1](q))*fen[i][2]); WEIT[(i,a["s"])].append(a)
s1,T1,k1,n1=zeichne(K,(0,0,BW,BH)); s2=set(); n2=set()
for g_,t_ in STATT:                                        # Gegend, die nur im Ausschnitt beschriftet ist: aufgehellt, mit Verweis
    add("kasten",-9e9,9e9,"".join(f'<polyline points="{pts(l.coords)}" fill="none" stroke="#111" stroke-width=".45" stroke-dasharray="1.8 1.2"/>' for l in lines(g_.exterior.difference(T_h(grenze).exterior.buffer(1.2)))))
    frei_=g_.difference(unary_union([box(q[0],q[1],q[0]+q[2],q[1]+q[3]) for q in [*KA.values(),*[NK["rahmen"] for NK in NKS]]]).buffer(1)); z_=shapely.maximum_inscribed_circle(max(polys(frei_),key=lambda p:p.area)).coords[0]
    add("kasten",-9e9,9e9,"".join(f'<text x="{z_[0]:.2f}" y="{z_[1]+d_:.2f}" font-size="{s_}" font-weight="700" fill="#111" stroke="#fff" stroke-width=".8" paint-order="stroke" text-anchor="middle">{esc(u_)}</text>' for d_,s_,u_ in ((-.6,4,t_),(3.2,2.8,"siehe Ausschnitt"))))
for i_,NK in enumerate(NKS,1):
    r=NK["rahmen"]; belege(box(r[0],r[1],r[0]+r[2],r[1]+r[3]),v=0); naht(); belege(box(r[0],r[1],r[0]+r[2],r[1]+5.2))
    if r[2]>70: mb=NK.get("balken_m",200)*1000/NK["massstab"]; br=r[0]+NK.get("balken",r[2]); nx,ny=NK.get("nord",(br-r[0]-12,r[3]-20)); belege(box(br-mb-6,r[1]+r[3]-7,br,r[1]+r[3])); belege(box(r[0]+nx,r[1]+ny,r[0]+nx+10.5,r[1]+ny+13))      # balken: rechtes Ende von Maßstab und Nordpfeil, in mm ab dem linken Rand
    a_,_,_,b_=zeichne(NK,tuple(r),i_,frozenset(s2 if NK.get("statt") else s1|s2)); s2|=a_; n2|=b_
mein=[a for a in ADR if a["drin"] and not a["garten"]]
alle={(a["s"],a["n"]) for a in mein if not a["u"]}; da={(s,n) for s,n,u in s1|s2}; fehlt=sorted(alle-da-{(a["s"],a["n"]) for v in WEIT.values() for a in v})
# Kästen
def kasten(q,inhalt,rand=True): add("kasten",q[1]-1,q[1]+q[3]+1,(f'<rect x="{q[0]}" y="{q[1]}" width="{q[2]}" height="{q[3]}" fill="#fff" stroke="#222" stroke-width=".3"/>' if rand else "")+inhalt)
def tx(x,y,t,fs,wt=400,col="#111",anker="start",ex=""): return f'<text x="{x:.2f}" y="{y:.2f}" font-size="{fs}" font-weight="{wt}" fill="{col}" text-anchor="{anker}" {ex}>{esc(t)}</text>'
ZR=json.load(open(base+"_zahlen.json")); tp=lambda n:f"{n:,}".replace(",","."); WZ="ca. "+tp(int(round(ZR["wohneinheiten"],-1))); q=KA["titel"]; x,y,w,h=q
s=tx(x+2.6,y+8.3,C["name"],9.4,700)+tx(x+2.9,y+12.8,C["ort"],3.8,500,"#444")
s+=f'<line x1="{x+2.8}" x2="{x+w-2.8}" y1="{y+14.7}" y2="{y+14.7}" stroke="#222" stroke-width=".25"/>'
s+=tx(x+2.9,y+(14.7+h)/2+1.7,WZ,5,700)+tx(x+2.9+tw(WZ,5)+1.4,y+(14.7+h)/2+1.7,"Wohneinheiten*",3.7,400)
kasten(q,s)
q=KA["probleme"]; x,y,w,h=q; s=tx(x+3,y+6,"Problemstellen",4.4,700); yy=y+11.6; sp=KA_sp=C.get("problem_spalten",1); PR=PST; HIN={z["nr"]:z.get("hinweis") for z in C["problemstellen"] if len(z.get("hinweis") or "")<32}; je=max(1,math.ceil(len(PR)/sp)); zh=min(5.9,(h-(14.6 if C.get("problem_hinweis") else 9.5))/je)
for i,p in enumerate(PR):
    a,b=divmod(i,je); X_=x+3+a*(w-3)/sp; Y_=yy+b*zh; s+=f'<circle cx="{X_+2.1:.2f}" cy="{Y_-.2:.2f}" r="2.1" fill="#c1121f"/>'+tx(X_+2.1,Y_+.85,str(p["nr"]),3,700,"#fff","middle")+tx(X_+5.6,Y_+1.15,p["name"],3.5,500)+(tx(X_+5.6+tw(p["name"],3.5,500)+1.6,Y_+1.15,HIN[p["nr"]],2.7,400,"#555") if HIN.get(p["nr"]) else "")
if not PR: s+=tx(x+3,y+10.6,"Noch keine bekannt. Platz für Notizen:",2.9,400,"#555")+"".join(f'<line x1="{x+3}" x2="{x+w-3}" y1="{z_:.1f}" y2="{z_:.1f}" stroke="#999" stroke-width=".15"/>' for z_ in np.arange(y+17,y+h-2,6.5))
if C.get("problem_hinweis"):
    for j,z in enumerate(C["problem_hinweis"]): s+=tx(x+3,y+h-2.4-(len(C["problem_hinweis"])-1-j)*3,z,2.6,400,"#555")
kasten(q,s)
q=KA["legende"]; x,y,w,h=q; bar=200*k1; t=K["drehung"]
s=f'<line x1="{x+3}" x2="{x+12}" y1="{y+4.6}" y2="{y+4.6}" stroke="#000" stroke-width="1.5"/>'+tx(x+14,y+5.6,"Bezirksgrenze",3,400)
s+=f'<rect x="{x+3}" y="{y+8}" width="9" height="3.6" fill="#f4f1ea" stroke="#bbb" stroke-width=".15"/><rect x="{x+5.8}" y="{y+8.7}" width="3.2" height="2.2" fill="#efeae1" stroke="#c4bcae" stroke-width=".13"/>'+tx(x+14,y+10.9,"blass = Nachbarbezirk" if C["name"].startswith("Bezirk") else "blass = außerhalb",3,400)
s+=tx(x+7.5,y+16.2,"26/1",2.4,500,"#333","middle")+tx(x+14,y+16.2,"Hinterhaus oder Anbau",3,400)
s+=f'<g transform="translate({x+w-8.5},{y+9.6}) rotate({t})"><path d="M0,-6 L2.3,2.8 L0,1.2 L-2.3,2.8Z" fill="#111"/><text x="0" y="-6.8" font-size="3.6" font-weight="700" text-anchor="middle">N</text></g>'
s+=f'<g transform="translate({x+3},{y+h-3.4})"><rect width="{bar:.2f}" height="1.1" fill="#111"/><rect x="{bar/2:.2f}" y=".18" width="{bar/2-.18:.2f}" height=".74" fill="#fff"/></g>'+tx(x+3,y+h-4.6,"0",2.5)+tx(x+3+bar/2,y+h-4.6,"100",2.5,anker="middle")+tx(x+3+bar,y+h-4.6,"200 m",2.5,anker="middle")
kasten(q,s)
for i_,NK in enumerate(NKS,1):
    r=NK["rahmen"]; e_=f"nkasten{i_}"; gr_=r[2]>70; br=r[0]+NK.get("balken",r[2]); mt=NK.get("balken_m",200); b2=mt*1000/NK["massstab"]
    add(e_,r[1]-1,r[1]+r[3]+1,f'<rect x="{r[0]}" y="{r[1]}" width="{r[2]}" height="5.2" fill="#111"/>'+tx(r[0]+2,r[1]+3.75,NK["titel"],3.1 if gr_ else 2.8,600,"#fff")+f'<rect x="{r[0]}" y="{r[1]}" width="{r[2]}" height="{r[3]}" fill="none" stroke="#111" stroke-width=".6"/>')
    if not gr_: continue
    add(e_,r[1]+r[3]-6,r[1]+r[3],f'<g transform="translate({br-b2-4},{r[1]+r[3]-2.6})"><rect x="-1.5" y="-3.4" width="{b2+5}" height="5.6" fill="#fff" fill-opacity=".85"/><rect width="{b2:.2f}" height=".9" fill="#111"/><text x="{b2/2:.2f}" y="-.9" font-size="2.3" text-anchor="middle">{mt} m</text></g>')
    nx_,ny_=NK.get("nord",(br-r[0]-12,r[3]-20)); nx_+=r[0]+5; ny_+=r[1]+8
    add(e_,r[1],r[1]+r[3],f'<g transform="translate({nx_},{ny_}) rotate({NK["drehung"]})"><circle r="4.6" cy="-1.4" fill="#fff" fill-opacity=".8"/><path d="M0,-4 L1.6,2 L0,.9 L-1.6,2Z" fill="#111"/><text x="0" y="-4.5" font-size="2.6" font-weight="700" text-anchor="middle">N</text></g>')
q="Karte 1:"+f"{K['massstab']:,}".replace(",",".")+" · Straßen, Gebäude: © OpenStreetMap-Mitwirkende, Overture Maps Foundation · Adressen: Datenquelle LGL, www.lgl-bw.de, dl-de/by-2-0 · *Schätzung aus Zensus 2022: © Statistisches Bundesamt, BKG, dl-de/by-2-0 · "+C.get("stand","")
EB=["flaeche","haus","strasse","blass","grenze","umriss","name","nummer","marke"]
def seite(nr,y0,y1):
    x_,y_,b_,h_=(y0,0,y1-y0,BH) if QUER else (0,y0,BW,y1-y0); bb,bh=(BW+2*RAND,BH+2*RAND) if EINZELN else (210,297) if QUER else (297,210)
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x_-RAND} {y_-RAND} {bb} {bh}" width="{bb}mm" height="{bh}mm" font-family="RC"><defs><clipPath id="h{nr}"><rect x="{x_}" y="{y_}" width="{b_}" height="{h_}"/></clipPath>']
    for i_,NK in enumerate(NKS,1): r=NK["rahmen"]; o.append(f'<clipPath id="n{nr}_{i_}"><rect x="{r[0]}" y="{r[1]}" width="{r[2]}" height="{r[3]}"/></clipPath>')
    o.append(f'</defs><g clip-path="url(#h{nr})"><rect x="{x_}" y="{y_}" width="{b_}" height="{h_}" fill="#fbf9f4"/>')
    w=lambda l:[s for e,a,b,s in E if e==l and (b>=y0 and a<=y1 or QUER and "kasten" in l)]
    ren=lambda s: s.replace('id="s',f'id="s{nr}_').replace('href="#s',f'href="#s{nr}_')
    for l in EB: o+=[f'<g>']+[ren(s) for s in w(l)]+['</g>']
    for i_,NK in enumerate(NKS,1):
        r=NK["rahmen"]
        if not (r[1]<y1 and r[1]+r[3]>y0 or QUER): continue
        o.append(f'<rect x="{r[0]}" y="{r[1]}" width="{r[2]}" height="{r[3]}" fill="#fbf9f4"/><g clip-path="url(#n{nr}_{i_})">')
        for l in EB: o+=[ren(s) for s in w(f"n{i_}_{l}")]
        o.append('</g>'); o+=w(f"nkasten{i_}")
    o+=w("kasten")
    o.append(f'<rect x="0" y="0" width="{BW}" height="{BH}" fill="none" stroke="#222" stroke-width=".5"/></g>')
    if EINZELN: fs_=min(1.95,1.95*(BW-3)/tw(q,1.95,400)); o.append(f'<rect x="0" y="{BH-3}" width="{BW}" height="3" fill="#fff"/><text x="1.5" y="{BH-.95}" font-size="{fs_:.2f}" fill="#444">{esc(q)}</text>')
    elif QUER:                                            # zwei Blätter hoch nebeneinander: Klebestreifen senkrecht, Quellen auf beide Blätter verteilt
        m=q.index(" · Adressen"); qt=(q[:m],q[m+3:])[nr-1]; o.append(f'<rect x="{x_}" y="{BH-3}" width="{b_}" height="3" fill="#fff"/><text x="{x_+(1.5 if nr==1 else UEB+1.5)}" y="{BH-.95}" font-size="1.95" fill="#444">{esc(qt)}</text>')
        xS=NAHT; li=f'<line x1="{xS}" x2="{xS}" y1="-{RAND}" y2="{BH+RAND}" stroke="#111" stroke-width=".2" stroke-dasharray="1.6 1.2"/>'; sch=lambda x,s:f'<text transform="translate({x},{BH/2}) rotate(-90)" font-size="2.7" font-weight="500" fill="#111" text-anchor="middle">{s}</text>'
        if nr==1: o.append(f'<rect x="{xS}" y="0" width="{UEB}" height="{BH}" fill="#fff" fill-opacity=".55"/>{li}<rect x="{xS+.7}" y="{BH/2-82}" width="3.6" height="164" fill="#fff"/>'+sch(xS+3.4,f'Klebestreifen – hier Blatt 2 auflegen, Schnittkante genau an die gestrichelte Linie · {esc(C["name"])}, Blatt 1 von 2 (links)'))
        else: o.append(li+sch(xS-1.5,f'Diesen Rand entlang der gestrichelten Linie abschneiden · {esc(C["name"])}, Blatt 2 von 2 (rechts)'))
    elif nr==1:
        yS=y1-UEB; o.append(f'<rect x="0" y="{yS}" width="{BW}" height="{UEB}" fill="#fff" fill-opacity=".55"/><line x1="-{RAND}" x2="{BW+RAND}" y1="{yS}" y2="{yS}" stroke="#111" stroke-width=".2" stroke-dasharray="1.6 1.2"/><rect x="60" y="{yS+.7}" width="163" height="3.6" fill="#fff"/><text x="{BW/2}" y="{yS+3.4}" font-size="2.7" font-weight="500" fill="#111" text-anchor="middle">Klebestreifen – hier Blatt 2 auflegen, Schnittkante genau an die gestrichelte Linie · {esc(C["name"])}, Blatt 1 von 2 (oben)</text>')
    else:
        o.append(f'<line x1="-{RAND}" x2="{BW+RAND}" y1="{y0}" y2="{y0}" stroke="#111" stroke-width=".2" stroke-dasharray="1.6 1.2"/><text x="{BW/2}" y="{y0-1.5}" font-size="2.7" font-weight="500" fill="#111" text-anchor="middle">Diesen Rand entlang der gestrichelten Linie abschneiden · {esc(C["name"])}, Blatt 2 von 2 (unten)</text>')
        o.append(f'<rect x="0" y="{y1-3}" width="{BW}" height="3" fill="#fff"/><text x="1.5" y="{y1-.95}" font-size="1.95" fill="#444">{esc(q)}</text>')
    o.append("</svg>"); return "\n".join(o)
css="".join(f"@font-face{{font-family:RC;font-weight:{w};src:url('file://{HIER}/schrift/roboto-condensed-latin-{w}-normal.woff2')}}" for w in(400,500,600,700))
open(OUT+".html","w").write(f'<!doctype html><html lang="de"><meta charset="utf-8"><title>{esc(C["name"])} – Verteilkarte</title><style>{css}@page{{size:{f"{BW+2*RAND:.0f}mm {BH+2*RAND:.0f}mm" if EINZELN else "210mm 297mm" if QUER else "297mm 210mm"};margin:0}}body{{margin:0}}svg{{display:block;break-after:page}}svg:last-child{{break-after:auto}}</style>'+(seite(1,0,BH) if EINZELN else seite(1,0,NAHT+UEB)+seite(2,NAHT,BW if QUER else BH))+"</html>")
print(json.dumps(bericht,ensure_ascii=False,indent=0)); print("Hausnummern im Bezirk:",len(alle),"davon auf der Karte:",len(alle)-len(fehlt),"| fehlen:",fehlt)
print("Bezirksstraßen ohne Namen auf der Karte:",sorted({a["s"] for a in mein if norm(a["s"]) not in {norm(z) for z in n1|n2}}))
