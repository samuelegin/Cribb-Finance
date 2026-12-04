BPS=10**4; WAD=10**18; PS=10**6; unit=10**6; MIND=1000
def val(c,p): return c*p//(unit*PS)
def power(c,p): return val(c,p)*8000//BPS
def liq(c,debt,p,req,mind=MIND):
    assert debt>power(c,p)
    mx=debt*5000//BPS
    if mx==0 or debt-mx<mind: mx=debt
    rp=min(req,mx); sv=rp*10500//BPS; seize=sv*unit*PS//p
    if seize>c:
        cv=val(c,p); cap=cv*BPS//10500; rp=min(rp,cap); seize=c
    return rp,seize
# partial at 1.7e12
print('partial',liq(10**8,140000000,1_700_000_000_000,10**9))
# dust market MinDebt=1e8 at 1.7e12
print('dustfull',liq(10**8,140000000,1_700_000_000_000,10**9,mind=10**8))
# exhaustion path at 1.024e12
p=1_024_000_000_000
r1,s1=liq(10**8,140000000,p,10**9); print('liq1',r1,s1)
c=10**8-s1; d=140000000-r1
r2,s2=liq(c,d,p,10**9); print('liq2',r2,s2,'bad',d-r2,'coll left',c-s2)
# interest 1000 blocks supply 1e9 borrow 1.4e8
S,B=10**9,140000000
u=B*WAD//S; k=8000*10**14; rate=200*10**14+800*10**14*u//k
f=(rate//6307200)*1000; i=B*f//WAD; fee=i*1000//BPS
print('interest',i,'fee',fee,'S+',i-fee)
# cap check at max
print(val(10**8,2*10**12), power(10**8,2*10**12))
