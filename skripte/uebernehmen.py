# Änderungen an Problemstellen aus dem gemeinsamen Stand in die Bezirksdatei übernehmen (Umriss, Name, Entfernen, Kommentare)
# Aufruf: python uebernehmen.py ../bezirke/6_west.json export.json   (Export aus der Firebase-Konsole: die ganze Datenbank, stand oder stand/6_west); danach problemstellen.py, karte.py, webkarte.py
import sys, json; from geo import *
def standAus(j,b):
    """Der Stand des Bezirks b steht als Text im Feld d, je nach Export verschieden tief"""
    for k in ("stand",b): j=j.get(k,j)
    if not isinstance(j.get("d"),str): sys.exit("Im Export steht kein Stand für "+b)
    return json.loads(j["d"])
def linie(t):
    """Gegenstück zu linieText in docs/programm/logik.js: Schritte von 0,00001 Grad"""
    z=[]; i=0
    while i<len(t):
        r=s=0
        while True:
            b=ord(t[i])-63; i+=1; r|=(b&31)<<s; s+=5
            if b<32: break
        z.append(~(r>>1) if r&1 else r>>1)
    x=np.cumsum(z[0::2])/1e5; y=np.cumsum(z[1::2])/1e5; e,n=_tr(x,y); return [[round(float(a),1),round(float(b),1)] for a,b in zip(e,n)]
from geo import _tr
if __name__=="__main__":
    f,t=sys.argv[1:3]; b=os.path.basename(f)[:-5]; j=standAus(json.load(open(t,encoding="utf-8")),b); C=json.load(open(f)); assert j["b"]==b,"Der Stand gehört zu einem anderen Bezirk: "+j["b"]
    P_=C["problemstellen"]
    for q in sorted(j["p"],key=lambda q:q["s"]):
        neu=q["s"][0]=="n"; p=next((x for x in P_ if (x.get("kennung")==q["s"] if neu else str(x["nr"])==q["s"])),None); weg=q.get("w") and q["w"][0]
        if weg:
            if p: P_.remove(p); print("entfernt:",p["nr"],p["name"])
            continue
        if p is None:
            if not neu or not q.get("u",[0])[0]: print("übersprungen:",q["s"]); continue
            p=dict(nr=max([x["nr"] for x in P_]+[0])+1,name="",haeuser=[],kennung=q["s"]); P_.append(p); print("neu:",p["nr"],q["n"][0])
        if q.get("n",[0])[0] and q["n"][0]!=p["name"]: p["name"]=q["n"][0]
        if q.get("u",[0])[0]: p["umriss"]=[linie(l) for l in q["u"][0]]; print("Umriss:",p["nr"],p["name"],[len(l) for l in p["umriss"]],"Punkte")
        k=[x[2] for x in q.get("k",[]) if not x[3]]
        if k: alt=p.get("hinweis",""); p["hinweis"]="; ".join([alt] * bool(alt)+[x for x in k if x not in alt]); print("Hinweis:",p["nr"],p["name"],"->",p["hinweis"])
    json.dump(C,open(f,"w"),ensure_ascii=False,indent=1); print("geschrieben:",f)
