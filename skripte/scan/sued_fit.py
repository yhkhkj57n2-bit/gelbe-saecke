import numpy as np, json
D=[("264",788,2778,505027,5370702),("256",611,2421,504924,5370936),("8/1",610,2882,504907,5370627),("a",676,3066,504950,5370512),("b",693,3115,504951,5370485),("9",700,3195,504954,5370432),("c",693,3240,504946,5370403),("d",650,3293,504920,5370375),("Bläsibad",1026,2956,505172,5370584),("258",682,2520,504966,5370878),("Bahnübergang",573,3017,504868.6,5370551),("Brücke",730,3026,504974.6,5370537)]
z=np.array([x-1j*y for _,x,y,_,_ in D]); q=np.array([e+1j*n for *_,e,n in D]); K=np.ones(len(D),bool)
for _ in range(8):
    (a,b),*_=np.linalg.lstsq(np.c_[z[K],np.ones(K.sum())],q[K],rcond=None); e=abs(a*z+b-q); K=e<max(6,2*np.median(e))
print("m/px %.4f Drehung %.2f"%(abs(a),np.degrees(np.angle(a))),{d[0]:round(float(x),1) for d,x in zip(D,e)},"benutzt",K.sum())
json.dump(dict(M=[[a.real,a.imag],[a.imag,-a.real],[b.real,b.imag]],pts=[[d[1],d[2],d[3],d[4]] for d,k in zip(D,K) if k]),open("karten/b6w_sued_init.json","w"))
