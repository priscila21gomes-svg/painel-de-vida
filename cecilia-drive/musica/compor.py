# Melodia original (valsa de caixinha de música) sintetizada do zero, sem nenhuma gravação externa.
import numpy as np, wave
SR = 44100; BEAT = 60/78; BAR = 3*BEAT
mel = [ [(76,1),(79,1),(84,1)], [(83,2),(81,1)], [(81,1),(84,1),(89,1)], [(88,2),(86,1)],
        [(84,1),(88,1),(91,1)], [(91,1.5),(89,.5),(88,1)], [(86,1),(84,1),(81,1)], [(83,3)],
        [(84,1),(83,1),(81,1)], [(81,1.5),(79,.5),(77,1)], [(76,1),(79,1),(84,1)], [(86,2),(83,1)],
        [(84,1),(81,1),(89,1)], [(88,1),(86,1),(83,1)], [(84,3)], [(79,1),(76,1),(72,1)] ]
chords = ['C','Am','F','G','C','Em','F','G','Am','F','C','G','F','G','C','C']
CH = {'C':[48,64,67,72],'Am':[45,64,69,72],'F':[41,65,69,72],'G':[43,62,67,71],'Em':[40,64,67,71]}
f = lambda m: 440*2**((m-69)/12)
PASSES = 2; L = int(SR*BAR*16*PASSES)
out = np.zeros(L)
def add(sig, t):
    i = int(t*SR) % L; n = len(sig)
    end = min(L, i+n); out[i:end] += sig[:end-i]
    if i+n > L: out[:i+n-L] += sig[end-i:]
def musicbox(m, amp=.22, dur=2.4):
    t = np.arange(int(SR*dur))/SR; fr = f(m)
    s = (np.sin(2*np.pi*fr*t)*np.exp(-t/0.9) + .35*np.sin(2*np.pi*fr*2.0*t)*np.exp(-t/0.35)
         + .18*np.sin(2*np.pi*fr*4.07*t)*np.exp(-t/0.12) + .08*np.sin(2*np.pi*fr*6.9*t)*np.exp(-t/0.05))
    return amp*s*np.minimum(1, t/0.004)
def flute(m, beats, amp=.10):
    d = beats*BEAT; t = np.arange(int(SR*(d+.6)))/SR; fr = f(m)
    vib = 1+.004*np.sin(2*np.pi*5*t)*np.minimum(1, t/.5)
    ph = 2*np.pi*np.cumsum(fr*vib)/SR
    env = np.minimum(1, t/.12)*np.where(t < d, 1, np.exp(-(t-d)/.18))
    return amp*env*(np.sin(ph)+.12*np.sin(2*ph))
def harp(m, amp=.11):
    t = np.arange(int(SR*2.2))/SR; fr = f(m)
    s = np.sin(2*np.pi*fr*t)*np.exp(-t/1.1) + .3*np.sin(4*np.pi*fr*t)*np.exp(-t/.45) + .1*np.sin(6*np.pi*fr*t)*np.exp(-t/.2)
    return amp*s*np.minimum(1, t/.006)
def pad(notes, amp=.022):
    d = BAR; t = np.arange(int(SR*(d+1.2)))/SR
    env = np.minimum(1, t/.9)*np.where(t < d, 1, np.exp(-(t-d)/.5))
    return amp*env*sum(np.sin(2*np.pi*f(n)*t)+np.sin(2*np.pi*f(n)*1.003*t) for n in notes)
for p in range(PASSES):
    for b in range(16):
        t0 = (p*16+b)*BAR; c = CH[chords[b]]
        add(pad(c[1:]), t0)
        add(harp(c[0]+12, .13), t0); add(harp(c[1], .08), t0+BEAT); add(harp(c[2], .08), t0+2*BEAT)
        if p == 1: add(harp(c[3], .05), t0+1.5*BEAT); add(harp(c[1]+12, .04), t0+2.5*BEAT)
        tt = t0
        for m, d in mel[b]:
            if p == 0: add(musicbox(m), tt)
            else: add(flute(m-12, d), tt); add(musicbox(m, .07), tt)
            tt += d*BEAT
    add(musicbox(96, .05), p*16*BAR); add(musicbox(100, .04), p*16*BAR + 8*BAR)
# reverb circular (o loop emenda sem corte)
rng = np.random.default_rng(7)
def verb(x, seed):
    n = int(SR*2.8); t = np.arange(n)/SR
    ir = np.random.default_rng(seed).standard_normal(n)*np.exp(-t/0.75); ir[:int(.012*SR)] = 0
    ir /= np.sqrt((ir**2).sum())
    k = np.zeros(L); k[:n] = ir
    return np.real(np.fft.ifft(np.fft.fft(x)*np.fft.fft(k)))
lft = out*.78 + verb(out, 1)*.5; rgt = out*.78 + verb(out, 2)*.5
st = np.stack([lft, rgt], 1); st /= np.abs(st).max()/0.8
with wave.open('ninar.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes())
print(L/SR, 's')
