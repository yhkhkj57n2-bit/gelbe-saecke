import json, numpy as np
from scipy.interpolate import RBFInterpolator
def warp(f):
    J=json.load(open(f)); M=np.array(J["M"]); A=np.array(J["pts"])
    if len(A)>40:
        res=A[:,2:4]-np.c_[A[:,:2],np.ones(len(A))]@M; r=RBFInterpolator(A[:,:2]/500,res,smoothing=2,kernel="thin_plate_spline")
        return lambda p:np.c_[np.asarray(p,float),np.ones(len(p))]@M+r(np.clip(np.asarray(p,float),A[:,:2].min(0)-60,A[:,:2].max(0)+60)/500)
    return lambda p:np.c_[np.asarray(p,float),np.ones(len(p))]@M
