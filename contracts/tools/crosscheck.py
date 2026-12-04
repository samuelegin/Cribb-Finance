#!/usr/bin/env python3
"""Independent cross-check for Cribb Finance Milestone 01.

This is NOT a Gno test run. It does two things with Python big integers:
 1. Mirrors the 64-bit limb algorithms of math.go (mul64, mul128by64,
    divmod192, mulDivFull) step by step and compares them with exact big-int
    arithmetic on edge cases and pseudo-random inputs.
 2. Recomputes, from the written specification, the literal expected values
    hard-coded in math_test.go, and asserts them.
Python mirrors prove the ALGORITHMS are right; they do not prove the Go/Gno
source compiles or behaves identically. Only `gno test` can show that.
"""
import random
M=2**64; MASK=2**64-1; M32=0xFFFFFFFF
BPS=10**4; WAD=10**18; PS=10**6; VS=10**6; VA=1; BPY=6307200

# ---- 1. limb mirror -------------------------------------------------------
def mul64(a,b):
    a0,a1,b0,b1=a&M32,a>>32,b&M32,b>>32
    p00,p01,p10,p11=a0*b0,a0*b1,a1*b0,a1*b1
    mid=(p00>>32)+(p01&M32)+(p10&M32); assert mid<M
    lo=((p00&M32)|(mid<<32))&MASK
    hi=(p11+(p01>>32)+(p10>>32)+(mid>>32)); assert hi<M
    return hi,lo
def mul128by64(hi,lo,c):
    h0,l0=mul64(lo,c); h1,l1=mul64(hi,c)
    w1=(h0+l1)&MASK; carry=1 if w1<h0 else 0
    w2=h1+carry; assert w2<M
    return (w2,w1,l0)
def bit(n,i):
    w2,w1,w0=n
    return ((w2>>(i-128)) if i>=128 else (w1>>(i-64)) if i>=64 else (w0>>i))&1
def setbit(q,i):
    w2,w1,w0=q
    if i>=128: w2|=1<<(i-128)
    elif i>=64: w1|=1<<(i-64)
    else: w0|=1<<i
    return (w2,w1,w0)
def divmod192(n,d):
    if n[0]==0 and n[1]==0: return (0,0,n[2]//d), n[2]%d
    top=191 if n[0]!=0 else 127
    q=(0,0,0); r=0
    for i in range(top,-1,-1):
        carry=r>>63
        r=((r<<1)&MASK)|bit(n,i)
        if carry==1 or r>=d:
            r=(r-d)&MASK
            q=setbit(q,i)
    return q,r
def val(t): return (t[0]<<128)|(t[1]<<64)|t[2]
def mulDivFull(a,b,c,d1,d2,up):
    if d1==0 or d2==0: return 'DIV0'
    h,l=mul64(a,b); q=mul128by64(h,l,c); r1=r2=0
    if d1!=1: q,r1=divmod192(q,d1)
    if d2!=1: q,r2=divmod192(q,d2)
    if q[0] or q[1]: return 'OVERFLOW'
    res=q[2]
    if up and (r1 or r2):
        if res==MASK: return 'OVERFLOW'
        res+=1
    return res
def exact(a,b,c,d1,d2,up):
    n=a*b*c; d=d1*d2
    r=-((-n)//d) if up else n//d
    return 'OVERFLOW' if r>MASK else r
edge=[0,1,2,3,10**6,10**18,2**32-1,2**32,2**32+1,2**63,MASK-1,MASK]
random.seed(20261201)
cases=0
for a in edge:
  for b in edge:
    for d in edge:
      if d==0: continue
      for up in (False,True):
        assert mulDivFull(a,b,1,d,1,up)==exact(a,b,1,d,1,up),(a,b,d,up); cases+=1
for _ in range(3000):
    a,b,c=[random.choice(edge+[random.getrandbits(random.randint(1,64))]) for _ in range(3)]
    d1,d2=[max(1,random.getrandbits(random.randint(1,64))) for _ in range(2)]
    if random.random()<0.2: d2=1
    for up in (False,True):
        assert mulDivFull(a,b,c,d1,d2,up)==exact(a,b,c,d1,d2,up),(a,b,c,d1,d2,up); cases+=1
print('limb mirror vs big-int: %d cases OK'%cases)

# ---- 2. scenario values used in math_test.go ------------------------------
cfg=dict(ltv=7000,lt=8000,bonus=500,base=200,low=800,high=30000,kink=8000,rf=1000,dec=6,mind=1000)
unit=10**cfg['dec']
def util(b,s):
    if s==0: return WAD if b else 0
    return WAD if b>=s else b*WAD//s
def rate(u):
    k,bs,lo,hi=[cfg[x]*10**14 for x in('kink','base','low','high')]
    return bs+lo*u//k if u<=k else bs+lo+hi*(u-k)//(WAD-k)
def accrue(s,b,res,dt):
    r=rate(util(b,s)); f=(r//BPY)*dt; i=b*f//WAD; fee=i*cfg['rf']//BPS
    return s+i-fee,b+i,res+fee
S0,B0=10**12,5*10**11
exp_rates={0:20000000000000000,4*10**17:60000000000000000,8*10**17:10**17,9*10**17:1600000000000000000,WAD:3100000000000000000}
for u,e in exp_rates.items(): assert rate(u)==e
exp_accrue={1:(1000000004995,500000005549,554),10:(1000000049943,500000055492,5549),1000:(1000004994292,500005549213,554921),6307200:(1031499999999,534999999998,3499999999)}
for dt,e in exp_accrue.items(): assert accrue(S0,B0,0,dt)==e,(dt,accrue(S0,B0,0,dt))
two=S0,B0,0
for _ in range(2): two=accrue(*two,BPY)
assert two==(1066103582158,573448424619,7344842461)
# shares
def sd(a,ta,ts): return a*(ts+VS)//(ta+VA)
def su(a,ta,ts): return -((-a*(ts+VS))//(ta+VA))
def ad(s,ta,ts): return s*(ta+VA)//(ts+VS)
def au(s,ta,ts): return -((-s*(ta+VA))//(ts+VS))
assert sd(1000,0,0)==10**9 and ad(10**9,1000,10**9)==1000
# donation: attacker deposits 1, donates D by raw accounting; victim deposits V
A_in=1; D=10**12; V=10**6
ta,ts=0,0
att=sd(A_in,ta,ts); ta+=A_in; ts+=att
ta+=D                       # donation inflates assets without shares
vic=sd(V,ta,ts)
print('donation: attacker shares',att,'victim shares',vic)
ta2,ts2=ta+V,ts+vic
vic_out=ad(vic,ta2,ts2); att_out=ad(att,ta2,ts2)
print('victim in',V,'out',vic_out,'attacker in',A_in+D,'out',att_out)
assert att_out< A_in+D
# collateral scenarios
price=2*10**6*PS   # 2 GNOT per token
def val_(amt,p): return amt*p//(unit*PS)
def power(amt,p): return val_(amt,p)*cfg['lt']//BPS
assert val_(10**8,price)==2*10**8 and power(10**8,price)==160000000
assert val_(10**8,price)*cfg['ltv']//BPS==140000000
assert 160000000*WAD//140000000==1142857142857142857
def liq(coll,debt,p,req):
    assert debt>power(coll,p)
    mx=debt*5000//BPS
    if mx==0 or debt-mx<cfg['mind']: mx=debt
    rp=min(req,mx)
    sv=rp*(BPS+cfg['bonus'])//BPS
    seize=sv*unit*PS//p
    if seize>coll:
        cv=val_(coll,p); cap=cv*BPS//(BPS+cfg['bonus']); assert cap>0
        rp=min(rp,cap); seize=coll
    return rp,seize,debt-rp,coll-seize
print('liq partial',liq(10**8,180000000,price,10**12))
print('liq requested small',liq(10**8,180000000,price,10**7))
print('liq insufficient',liq(10**7,180000000,price,10**12))
print('liq dust collateral',liq(1,10,price,10**12))
print('liq dust debt',liq(1000,1700,price,10**12))
