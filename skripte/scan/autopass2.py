# wie autopass, aber zweistufig (grob -> fein) und mit frei wählbarer Suche
import sys, time; import os; sys.path[:0]=[os.path.dirname(os.path.abspath(__file__)),os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from autopass import run
import numpy as np, json
scan,out,LL,roi,c=sys.argv[1:6]; LL=tuple(map(float,LL.split(","))); roi=tuple(map(int,roi.split(","))); c=tuple(map(float,c.split(",")))
r0,r1=map(float,sys.argv[6].split(",")); sr=float(sys.argv[7]) if len(sys.argv)>7 else 300
t=time.time()
m,sc,rot=run(scan,out,LL,roi,c,np.arange(r0,r1,2.0),[0.6435],f=0.2,search=sr); print("grob: Güte %.3f Drehung %.1f"%(m,rot),f"{time.time()-t:.0f}s")
m,sc,rot=run(scan,out,LL,roi,c,np.arange(rot-2,rot+2.1,0.5),np.arange(0.625,0.666,0.005),f=0.25,search=sr); print("fein: Güte %.3f m/px %.4f Drehung %.2f"%(m,sc,rot),f"{time.time()-t:.0f}s")
