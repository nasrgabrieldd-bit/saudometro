# Batida lo-fi própria do Saudômetro (sintetizada, sem amostras de terceiros).
# uso: python3 lofi.py <duracao_s> <saida.wav>
import sys, numpy as np, soundfile as sf
SR = 48000
dur, out = float(sys.argv[1]), sys.argv[2]
rng = np.random.default_rng(14)
BPM = 78; beat = 60 / BPM; bar = 4 * beat; SW = 0.62
n = int((dur + 1) * SR); mix = np.zeros(n, np.float32)

def put(x, at, g=1.0):
    i = int(at * SR)
    if i >= n or i < 0: return
    j = min(n, i + len(x)); mix[i:j] += g * x[:j - i]

def lp(x, k):
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x): acc += k * (v - acc); y[i] = acc
    return y

def kick():
    t = np.arange(int(.35 * SR)) / SR; f = 45 + 70 * np.exp(-t / .025)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .09) * .8).astype(np.float32)

def snare():
    t = np.arange(int(.28 * SR)) / SR; nz = lp(rng.standard_normal(len(t)), .25)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t / .04)
    return ((nz * .5 * np.exp(-t / .06) + body * .25)).astype(np.float32)

def hat():
    t = np.arange(int(.05 * SR)) / SR; nz = rng.standard_normal(len(t)); nz = nz - lp(nz, .3)
    return (nz * np.exp(-t / .012) * .12).astype(np.float32)

def rhodes(freqs, length):
    t = np.arange(int(length * SR)) / SR; s = np.zeros_like(t)
    for f in freqs:
        s += np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / .25) + .08 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / .12)
    env = np.minimum(1, t / .015) * np.exp(-t / (length * .7))
    trem = 1 + .12 * np.sin(2 * np.pi * 4.2 * t)
    return (lp(s * env * trem, .2) / len(freqs) * .32).astype(np.float32)

def bass(f, length):
    t = np.arange(int(length * SR)) / SR
    return (np.sin(2 * np.pi * f * t) * np.minimum(1, t / .01) * np.exp(-t / (length * .6)) * .38).astype(np.float32)

mid = lambda m: 440 * 2 ** ((m - 69) / 12)
# Fmaj7 – Em7 – Dm7 – Cmaj7 (romântico, sem citação de nenhuma música)
ACORDES = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]
RAIZ = [41, 40, 38, 36]
K, S = kick(), snare()
b = 0; t0 = 0.0
while t0 < dur + 1:
    ac = ACORDES[b % 4]
    put(rhodes([mid(m) for m in ac], bar * .95), t0)
    put(rhodes([mid(ac[-1] + 12)], beat * .9), t0 + 2.5 * beat, .5)   # notinha de resposta
    put(bass(mid(RAIZ[b % 4]), bar * .5), t0)
    put(bass(mid(RAIZ[b % 4]), beat * 1.2), t0 + 2.5 * beat, .7)
    for k in (0, 1.75, 2.5): put(K, t0 + k * beat)
    for s in (1, 3): put(S, t0 + s * beat)
    for i in range(8):
        put(hat(), t0 + (i // 2) * beat + (0 if i % 2 == 0 else SW * beat), .8 if i % 2 == 0 else .5)
    b += 1; t0 += bar
# chiado de vinil bem baixo
crack = lp(rng.standard_normal(n), .05) * .01
pops = (rng.random(n) > .99985) * rng.standard_normal(n) * .08
mix += (crack + pops).astype(np.float32)
# entrada e saída suaves
fi = int(.8 * SR); mix[:fi] *= np.linspace(0, 1, fi)
fo = int(1.5 * SR); mix[-fo:] *= np.linspace(1, 0, fo)
mix = mix[:int(dur * SR)]
mix /= max(1e-6, np.abs(mix).max()); mix *= .9
sf.write(out, np.stack([mix, mix], 1), SR)
print('lofi ok', round(dur, 1))
