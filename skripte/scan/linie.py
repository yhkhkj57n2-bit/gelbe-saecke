import cv2, numpy as np, sys
src,out=sys.argv[1],sys.argv[2]; im=cv2.imread(src,0); b=(im<128).astype(np.uint8)
k=int(sys.argv[3]) if len(sys.argv)>3 else 15
o=cv2.morphologyEx(b,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)))
o=cv2.morphologyEx(o,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
n,lab,st,_=cv2.connectedComponentsWithStats(o); keep=np.zeros_like(o)
for i in range(1,n):
    x,y,w,h,a=st[i]; d=np.hypot(w,h)
    if d>170: keep[lab==i]=1; print(f"Komponente {i}: x={x} y={y} b={w} h={h} Fläche={a} Dicke~{a/d:.0f}")
v=cv2.cvtColor(255-(b*90),cv2.COLOR_GRAY2BGR); v[keep>0]=(0,0,230)
cv2.imwrite(out,cv2.resize(v,None,fx=.42,fy=.42,interpolation=cv2.INTER_AREA)); np.save(out.replace(".png",".npy"),keep)
