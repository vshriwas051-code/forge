"""Sculpts muscle relief onto the subdivided body. Everything is described once, on the left side, and mirrored."""
import numpy as np
sm=lambda a,b,t:(lambda s:s*s*(3-2*s))(np.clip((t-a)/(b-a),0,1))
def unit(v):return v/np.linalg.norm(v)
class Limb:
    """Unrolls a limb: t runs along the bone (0..1), angle around it. 0 is the front, 90 the outside."""
    def __init__(s,P,N,a,b,front,mask):
        s.a=np.array(a,float);s.ax=np.array(b,float)-s.a;s.L=np.linalg.norm(s.ax);s.d=s.ax/s.L
        f=np.array(front,float);s.f=unit(f-s.d*(f@s.d));s.o=np.cross(s.d,s.f)
        if s.o[0]<0:s.o=-s.o
        q=P-s.a;s.t=(q@s.d)/s.L;s.u=q@s.f;s.v=q@s.o;s.r=np.hypot(s.u,s.v);s.ang=np.degrees(np.arctan2(s.v,s.u));s.mask=mask
        # typical radius along the limb, for turning angles into distances
        bins=np.linspace(-.2,1.2,29);k=np.digitize(s.t,bins);med=np.array([np.median(s.r[(k==i)&(mask>.6)]) if ((k==i)&(mask>.6)).sum()>5 else np.nan for i in range(30)]);ok=~np.isnan(med);med=np.interp(np.arange(30),np.arange(30)[ok],med[ok]);s.R=med[k]
    def dist(s,pts,n=40):
        pts=np.array(pts,float);w=np.linspace(0,len(pts)-1,n);k=np.minimum(w.astype(int),len(pts)-2) if len(pts)>1 else np.zeros(n,int);f=(w-k)[:,None]
        c=pts[k]*(1-f)+pts[np.minimum(k+1,len(pts)-1)]*f;best=np.full(len(s.t),9.);wh=np.zeros(len(s.t))
        for i,(t,a) in enumerate(c):
            da=(s.ang-a+180)%360-180;d=np.hypot((s.t-t)*s.L,np.radians(da)*s.R);m=d<best;best[m]=d[m];wh[m]=i/(n-1)
        return best,wh
class View:
    """Flat view of the torso: F front, B back (x,y) or S side (z,y)."""
    def __init__(s,P,N,k,mask):
        s.xy=P[:,[2,1]] if k=='S' else P[:,[0,1]];nn=N[:,0] if k=='S' else N[:,2]*(1 if k=='F' else -1);s.mask=sm(-.12,.3,nn)*mask
    def dist(s,pts,n=60):
        pts=np.array(pts,float);w=np.linspace(0,len(pts)-1,n);k=np.minimum(w.astype(int),max(len(pts)-2,0));f=(w-k)[:,None];c=pts[k]*(1-f)+pts[np.minimum(k+1,len(pts)-1)]*f
        best=np.full(len(s.xy),9.);wh=np.zeros(len(s.xy))
        for i,q in enumerate(c):
            d=np.hypot(*(s.xy-q).T);m=d<best;best[m]=d[m];wh[m]=i/(n-1)
        return best,wh
    def inside(s,poly,widths):
        """0 at the border, 1 once every edge is at least its own softness away."""
        poly=np.array(poly,float);n=len(poly);x,y=s.xy.T;inn=np.zeros(len(x),bool);v=np.full(len(x),9.)
        for i in range(n):
            a,b=poly[i],poly[(i+1)%n];c=((a[1]>y)!=(b[1]>y));xi=(b[0]-a[0])*(y-a[1])/((b[1]-a[1]) or 1e-9)+a[0];inn^=c&(x<xi)
            e=b-a;t=np.clip(((s.xy-a)@e)/(e@e),0,1);d=np.hypot(*(s.xy-a-t[:,None]*e).T);v=np.minimum(v,d/widths[i%len(widths)])
        return sm(0,1,v)*inn
def lerp(vals,wh):return np.interp(wh,np.linspace(0,1,len(vals)),vals) if np.ndim(vals) else vals

def sculpt(P,N,W,J,quads,smooth):
    """W: dict of region masks per vertex, J: joint positions."""
    P=P.copy();N=N.copy();N[:,0]*=np.where(P[:,0]<0,-1,1);P[:,0]=np.abs(P[:,0])
    trunk,arm,leg=W['trunk'],W['arm'],W['leg'];tors=np.clip(trunk+.0,0,1)
    F,B,S=View(P,N,'F',1-sm(.6,.95,arm)*(P[:,0]>2.6)),View(P,N,'B',1-sm(.6,.95,arm)*(P[:,0]>2.6)),View(P,N,'S',tors)
    UA=Limb(P,N,J['shoulder']+[.18,-.12,0],J['elbow'],[0,0,1],W['uarm']);FA=Limb(P,N,J['elbow'],J['wrist'],[-.35,.75,.55],W['farm']);TH=Limb(P,N,J['hip'],J['knee'],[0,0,1],W['thigh']);SH=Limb(P,N,J['knee'],J['ankle'],[0,0,1],W['shin'])
    h=np.zeros(len(P));raise_=[];cut=np.zeros(len(P))
    def belly(R,pts,r,H,mask=None,p=1.4):
        d,w=R.dist(pts);rr=lerp(r,w);raise_.append(lerp(H,w)*np.clip(1-(d/rr)**2,0,1)**p*(R.mask if mask is None else mask))
    def patch(R,poly,H,widths):raise_.append(H*R.inside(poly,widths)*R.mask)
    def groove(R,pts,w,D,mask=None):
        nonlocal cut
        d,k=R.dist(pts);cut=np.maximum(cut,lerp(D,k)*np.exp(-(d/lerp(w,k))**2)*(R.mask if mask is None else mask))
    # chest
    patch(F,[(.05,5.78),(.85,5.86),(1.55,5.92),(2.05,5.72),(2.35,5.3),(2.12,4.92),(1.8,4.55),(1.35,4.22),(.85,4.08),(.38,4.16),(.05,4.5)],.2,[.8,.9,.7,.5,.4,.28,.26,.26,.26,.22,.16])
    groove(F,[(.1,5.35),(.9,5.36),(1.75,5.5)],.13,[.012,.03,.012])
    groove(F,[(0,5.75),(0,5.0),(0,4.35)],[.1,.09,.13],[.05,.1,.09])
    groove(F,[(1.5,5.95),(1.95,5.72),(2.32,5.25)],.11,[.02,.06,.07])
    # abs
    for a,b,x in((4.0,3.6,.6),(3.53,3.08,.64),(3.01,2.52,.64)):patch(F,[(.045,a+.03),(x*.6,a+.02),(x,a-.06),(x+.02,b+.07),(x*.7,b),(.045,b)],.13,[.14,.14,.13,.14,.14,.1])
    patch(F,[(.045,2.42),(.62,2.42),(.66,1.9),(.42,1.2),(.045,.85)],.08,[.2,.2,.24,.25,.12])
    groove(F,[(0,4.2),(0,2.6)],.075,.07);groove(F,[(0,2.3),(0,1.2)],.07,[.05,.015])
    groove(F,[(.62,4.08),(.74,3.5),(.77,2.6),(.7,1.9),(.5,1.3)],.13,[.05,.09,.08,.06,.02])
    groove(F,[(1.42,2.12),(1.2,1.72),(.85,1.3),(.5,.95)],.13,[.05,.1,.09,.03])
    groove(F,[(.25,4.12),(.62,3.98),(1.05,3.6),(1.32,3.2)],.13,[.02,.05,.04,.01])
    patch(F,[(.82,3.3),(1.5,3.1),(1.6,2.3),(1.4,2.15),(.85,2.0)],.07,[.3,.3,.3,.18,.2])
    # serratus and ribs under the arm
    for i in range(4):
        y=4.55-.4*i;belly(S,[(.05,y+.14),(.5,y-.02),(.98-.05*i,y-.24)],[.12,.19,.13],[.05,.12,.07]);belly(F,[(1.78-.13*i,y+.0),(1.38-.1*i,y-.2)],[.17,.12],[.09,.03])
    # collar bones and neck
    belly(F,[(.14,5.97),(.65,6.0),(1.2,6.12),(1.8,6.12)],[.1,.09,.09,.12],[.09,.08,.07,.04],p=1);groove(F,[(.5,6.22),(1.15,6.28)],.16,.05)
    belly(F,[(.11,6.0),(.34,6.5),(.6,7.15)],[.09,.15,.15],[.1,.09,.04]);groove(F,[(0,6.05),(0,6.12)],.14,.1)
    # shoulders: three heads
    belly(UA,[(-.12,18),(.1,28),(.32,40),(.5,62)],[.3,.42,.32,.14],[.09,.17,.12,.02],1-.0*arm);belly(UA,[(-.16,88),(.08,88),(.32,86),(.55,80)],[.34,.46,.36,.14],[.09,.19,.14,.02],1);belly(UA,[(-.1,158),(.1,148),(.32,132),(.5,105)],[.34,.42,.3,.12],[.09,.17,.11,.02],1)
    # upper arm
    m=np.clip(arm*1.4,0,1);belly(UA,[(.28,-20),(.55,-8),(.86,-2)],[.2,.45,.2],[.06,.26,.05],m);groove(UA,[(.4,-10),(.7,-6)],.05,.025,m)
    belly(UA,[(.52,58),(.75,55),(.95,48)],[.12,.2,.15],[.03,.09,.05],m)
    belly(UA,[(.24,140),(.48,132),(.72,140)],[.2,.37,.16],[.05,.2,.05],m);belly(UA,[(.14,-168),(.45,-155),(.72,-165)],[.24,.4,.17],[.06,.19,.05],m);groove(UA,[(.42,172),(.62,176),(.95,180)],[.08,.16,.18],[.05,.08,.03],m)
    groove(UA,[(.45,92),(.7,95),(.95,95)],.1,[.03,.07,.03],m);groove(UA,[(.25,-82),(.6,-80),(.92,-85)],.12,[.04,.07,.04],m)
    # forearm
    m=W['farm']*sm(.02,.12,FA.t)*1.+W['uarm']*0;m=np.clip(W['farm']+.4*sm(.8,1,UA.t)*W['uarm'],0,1)
    belly(FA,[(-.06,68),(.18,62),(.42,55),(.62,50)],[.24,.34,.24,.1],[.08,.16,.09,.01],m);belly(FA,[(.02,-50),(.24,-48),(.5,-30),(.7,-20)],[.24,.38,.26,.12],[.06,.15,.08,.01],m);belly(FA,[(.04,150),(.26,140),(.52,130),(.7,125)],[.2,.32,.22,.1],[.05,.13,.07,.01],m);belly(FA,[(.08,-120),(.3,-125),(.6,-130)],[.2,.28,.15],[.04,.08,.02],m)
    # back
    groove(B,[(0,6.5),(0,5.6),(0,4.6),(0,3.4),(0,2.1)],[.12,.1,.1,.12,.15],[.02,.07,.1,.13,.08])
    belly(B,[(.28,1.95),(.36,2.6),(.34,3.3),(.24,4.2)],[.22,.33,.3,.16],[.06,.17,.14,.03])
    patch(B,[(.04,7.2),(.42,6.7),(1.0,6.38),(1.75,6.12),(1.95,5.9),(1.25,5.62),(.72,5.1),(.36,4.3),(.04,3.5)],.13,[.3,.3,.4,.3,.25,.25,.24,.2,.12])
    patch(B,[(.12,3.35),(.5,4.25),(.95,4.72),(1.6,4.82),(2.02,4.75),(1.85,4.2),(1.5,3.35),(1.15,2.75),(.65,2.35),(.3,2.3)],.2,[.3,.26,.26,.3,.4,.35,.35,.35,.4,.3])
    belly(B,[(.82,5.0),(1.35,5.2),(1.95,5.42)],[.2,.3,.22],[.08,.17,.08]);belly(B,[(1.15,4.78),(1.65,4.95),(2.1,5.12)],[.14,.2,.18],[.07,.14,.08])
    groove(B,[(.68,5.75),(.62,5.2),(.78,4.82)],.11,[.03,.08,.05]);groove(B,[(.95,5.6),(1.5,5.68),(2.0,5.72)],.1,[.03,.06,.05])
    # glutes and hips
    groove(B,[(.12,.32),(.6,.2),(1.1,.32),(1.4,.55)],.12,[.04,.09,.07,.01]);groove(S,[(-.15,1.6),(-.1,1.1),(-.2,.7)],.2,[.03,.09,.05]);belly(S,[(-.25,2.0),(.1,1.85),(.3,1.45)],[.2,.32,.2],[.04,.09,.03]);belly(B,[(.45,1.5),(.85,1.1),(1.05,.7)],[.4,.62,.4],[.04,.13,.05])
    # thigh
    m=np.clip(leg*1.3,0,1)*sm(-.02,.12,TH.t)
    belly(TH,[(.1,4),(.42,2),(.7,-2),(.84,-4)],[.24,.5,.34,.16],[.05,.2,.15,.02],m);belly(TH,[(.16,72),(.48,62),(.72,52),(.88,42)],[.4,.55,.4,.2],[.06,.2,.17,.04],m);belly(TH,[(.45,-40),(.7,-46),(.86,-44),(.95,-34)],[.16,.42,.4,.2],[.03,.2,.24,.07],m)
    belly(TH,[(.0,-55),(.25,-88),(.55,-100)],[.45,.55,.3],[.05,.12,.03],m);belly(TH,[(-.02,38),(.18,-14),(.42,-66),(.8,-104)],.13,[.03,.055,.05,.03],m)
    belly(TH,[(.14,158),(.45,150),(.72,140),(.92,122)],[.32,.48,.32,.14],[.05,.2,.13,.05],m);belly(TH,[(.14,-162),(.45,-152),(.72,-142),(.94,-126)],[.32,.46,.3,.13],[.05,.19,.12,.05],m)
    groove(TH,[(.2,104),(.55,104),(.88,98)],.13,[.03,.09,.05],m);groove(TH,[(.35,-172+351),(.8,180)],.1,.05,m);groove(TH,[(.9,-14),(.93,22)],.12,.05,m);belly(TH,[(.99,-4),(1.05,-4)],[.28,.24],[.09,.06],np.clip(leg*2,0,1),p=1)
    # calf
    m=np.clip(W['shin']*1.4,0,1)
    belly(SH,[(.03,-152),(.2,-142),(.36,-138),(.44,-142)],[.2,.5,.42,.18],[.05,.26,.22,.04],m);belly(SH,[(.03,150),(.18,143),(.32,142),(.39,146)],[.2,.44,.36,.16],[.05,.22,.18,.04],m);belly(SH,[(.3,112),(.5,132),(.7,158)],[.2,.26,.14],[.05,.1,.03],m);belly(SH,[(.32,-108),(.52,-128),(.7,-158)],[.2,.24,.14],[.05,.1,.03],m)
    belly(SH,[(.08,30),(.28,26),(.55,16),(.75,4)],[.18,.28,.2,.08],[.05,.12,.07,.01],m);belly(SH,[(.1,78),(.35,80),(.62,88)],[.15,.22,.12],[.04,.08,.02],m);groove(SH,[(.1,-22),(.5,-14),(.8,-14)],.08,[.03,.045,.01],m);groove(SH,[(.3,180),(.42,180)],.09,.05,m)
    # soft maximum keeps valleys between neighbours but rounds the ridge where they overlap
    A=np.array(raise_);k=40.;h=np.log(np.exp(A*k).mean(0)*len(A)-len(A)+1)/k
    h=h-cut
    return smooth(h,2)
