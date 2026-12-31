# Aufnahmedatum der Luftbilder: fragt das Landesamt (LGL) für jeden Quadratkilometer des Bezirks und trägt die Daten in die Bezirksdatei ein.
# Aufruf: python luftbild.py ../bezirke/6_west.json; danach webkarte.py und fassung.js. Ab und zu wiederholen, das Land erneuert die Bilder etwa alle zwei Jahre.
import sys, json, re, math, datetime, urllib.parse, urllib.request; from shapely.geometry import Polygon, box
f=sys.argv[1]; C=json.load(open(f)); grenze=Polygon(json.load(open(f"{f[:-5]}_grenze.json")))
DIENST="https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_Bildflugkacheln_Aktualitaet"; EBENE="verm:v_dop_20_bildflugkacheln"
def datum(x,y):
    q=dict(SERVICE="WMS",VERSION="1.3.0",REQUEST="GetFeatureInfo",LAYERS=EBENE,QUERY_LAYERS=EBENE,STYLES="",CRS="EPSG:25832",BBOX=f"{x-50},{y-50},{x+50},{y+50}",WIDTH=101,HEIGHT=101,I=50,J=50,FORMAT="image/png",INFO_FORMAT="text/plain")
    t=urllib.request.urlopen(DIENST+"?"+urllib.parse.urlencode(q),timeout=30).read().decode("utf8","replace"); m=re.search(r"befliegungsdatum = (\d{4}-\d\d-\d\d)",t)
    if not m: raise SystemExit(f"Keine Auskunft für {x},{y}: {t[:300]}")
    return m[1]
e0,n0,e1,n1=[math.floor(v/1000) for v in grenze.bounds]; alle={}
for e in range(e0,e1+1):
    for n in range(n0,n1+1):
        q=box(e*1000,n*1000,e*1000+1000,n*1000+1000).intersection(grenze)
        if q.area>100: p=q.representative_point(); alle[e,n]=datum(round(p.x),round(p.y)); print(e,n,alle[e,n])
C["luftbild"]=dict(aufnahme=sorted(set(alle.values())),abgefragt=datetime.date.today().isoformat())
json.dump(C,open(f,"w"),ensure_ascii=False,indent=1); print(C["luftbild"])
