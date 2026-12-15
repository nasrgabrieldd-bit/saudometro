# Efeitos sonoros sintetizados (originais) para o Reels 1. Gera sfx.wav, 18 s, 48 kHz.
import numpy as np, wave
SR=48000; DUR=39.2; out=np.zeros(int(SR*DUR)); rng=np.random.default_rng(7)
def env(n,a=.004,r=None):
    t=np.arange(n)/SR; e=np.minimum(1,t/a); return e*np.exp(-t/(r or .08))
def lp(x,k): # passa-baixa simples
    y=np.zeros_like(x); acc=0
    for i,v in enumerate(x): acc+= k*(v-acc); y[i]=acc
    return y
def add(t,x,g=1.0):
    i=int(t*SR); out[i:i+len(x)]+=g*x[:max(0,len(out)-i)]
def whoosh(d=.32):
    n=int(SR*d); x=rng.standard_normal(n); x=lp(x,.08)-lp(x,.01); t=np.linspace(0,1,n); return x*np.sin(np.pi*t)**2*2.2
def thud():
    n=int(SR*.25); t=np.arange(n)/SR; f=90*np.exp(-t*6)+55; return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.002,.07)
def stamp():
    n=int(SR*.3); t=np.arange(n)/SR; body=np.sin(2*np.pi*np.cumsum(70+60*np.exp(-t*30))/SR)*env(n,.001,.06)
    hit=lp(rng.standard_normal(n),.35)*env(n,.0005,.018)
    return body*1.1+hit*0.9
def pop():
    n=int(SR*.09); t=np.arange(n)/SR; f=380+900*t/0.09; return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.002,.03)
def tic():
    n=int(SR*.03); t=np.arange(n)/SR; return (np.sin(2*np.pi*2300*t)*.6+rng.standard_normal(n)*.3)*env(n,.0005,.006)
def scribble(d=.42):
    n=int(SR*d); x=rng.standard_normal(n); x=lp(x,.5)-lp(x,.12); t=np.arange(n)/SR
    am=.55+.45*np.sin(2*np.pi*11*t); return x*am*np.sin(np.pi*t/d)*.55
for ts in [0.0,3.0,7.05,10.75,13.05,17.95,22.35,25.89,30.28,33.8]: add(ts,whoosh(),.5)
add(0.33,thud(),.8)
for ts in [0.95,17.4]: add(ts,stamp(),.75)
for ts in [1.5,3.15,3.85,4.85,10.2,12.55,16.05,18.15,21.0,21.35,22.61,24.6,27.1,28.1,30.38,32.0,34.03,35.1,37.0]: add(ts,pop(),.45)
for ts,d in [(5.9,.45),(9.95,.45),(14.75,.35),(24.95,.4),(26.3,.4),(28.1,.4),(32.0,.4)]: add(ts,scribble(d),.6)
add(15.3,tic(),.5)
eio=lambda x: 4*x**3 if x<.5 else 1-(-2*x+2)**3/2
prev=0
for i in range(0,851):
    tt=11.95+i/1000; f=eio(min(1,i/850)); n=min(9,int(f*9+1e-6))
    if n>prev: add(tt,tic(),.5); prev=n
out=out/np.max(np.abs(out))*0.7
fade=int(SR*.3); out[-fade:]*=np.linspace(1,0,fade)
pcm=(np.stack([out,out],1)*32767).astype('<i2')
w=wave.open('sfx_v4.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
print('ok')
