"""Original 120 bpm instrumental. Render with Python and NumPy."""
import wave
from pathlib import Path
import numpy as np

rate = 48000
mix = np.zeros((20 * rate, 2))
rng = np.random.default_rng(37)
tau = 2 * np.pi

def layer(at, signal, pan=0):
    i = round(at * rate)
    dest = mix[i:i+len(signal)]
    dest += signal[:len(dest), None] * np.sqrt([1-pan, 1+pan])

def time(length):
    return np.arange(round(rate*length))/rate

def synth(at, key, length, gain, pan=0, kind='bell'):
    t = time(length)
    phase = tau * 440 * 2**((key-69)/12) * t
    if kind == 'pad':
        sound = sum(np.sin(phase*f) for f in [.996,1,1.005])/3 + .18*np.sin(2*phase)
        env = (1-np.exp(-12*t))*np.minimum(1,(length-t)*2.5)
    elif kind == 'bass':
        sound = np.tanh(1.5*np.sin(phase)+.33*np.sin(phase*2))
        env = (1-np.exp(-180*t))*np.minimum(1,(length-t)*12)*np.exp(-1.6*t)
    else:
        sound = np.sin(phase + 1.2*np.exp(-20*t)*np.sin(phase*2))+.16*np.sin(phase*3)*np.exp(-10*t)
        env = (1-np.exp(-400*t))*np.exp(-5*t)*np.minimum(1,(length-t)*8)
    layer(at, sound*env*gain,pan)

def noise(t, n):
    x = rng.normal(size=len(t))
    return np.convolve(x, np.ones(n)/np.sqrt(n), 'same')

chords = [(38,[54,57,61,64]),(33,[52,56,59,61]),(40,[56,59,62,66]),(37,[52,56,59,64]),
          (38,[54,57,61,64]),(42,[57,61,64,68]),(35,[54,57,61,62]),(40,[56,59,62,66]),
          (38,[54,57,61,64]),(33,[52,56,59,61])]
for bar,(root,notes) in enumerate(chords):
    a = 2*bar
    for j,n in enumerate(notes):
        synth(a+j*.026,n,2.34,.065,(-1)**j*.55,'pad')
    for dt,pitch,dur in [(0,root,.64),(.75,root+12,.21),(1.25,root,.59)]:
        if bar==9 and dt: continue
        synth(a+dt,pitch,dur,.20,0,'bass')
    for j,dt in enumerate([0,.375,.75,1.25,1.5] if bar%2==0 else [0,.5,.875,1.5]):
        if bar==9 and j>0: break
        n = notes[([1,3,2,0,1] if bar%2==0 else [3,2,1,0])[j]]+12
        if bar==9: n=81
        for delay,level,pan in [(0,1,.13),(.375,.26,-.6),(.75,.12,.7)]:
            synth(a+dt+delay,n,1.3,.135*level,pan*(-1)**j)
    for j in range(8):
        at=a+j/4
        if at>18: break
        if j in ([0,5] if bar in [0,5,8] else [0,3,4,6]):
            t=time(.42)
            layer(at,.46*np.sin(tau*(53*t+2.65*(1-np.exp(-42*t))))*np.exp(-12*t))
        if j in [2,6] and bar>0:
            t=time(.18)
            layer(at,.095*(noise(t,6)+np.sin(tau*192*t))*np.exp(-25*t))
        if at>=2 and at<17:
            t=time(.10)
            layer(at,np.diff(rng.normal(size=len(t)+1))*.028*np.exp(-t*(48 if j%2 else 110)),.32*(-1)**j)
for at in [2.5,6,10,14,17]:
    t=time(.71)
    layer(at-.51,noise(t,35)*.068*np.exp(-abs(t-.47)*10),-.2)
    for j,n in enumerate([81,88]):
        synth(at+j*.054,n,.9,.056,.45)
mix *= np.clip((20-time(20))[:,None]/1.2,0,1)
mix = np.tanh(1.55*mix)
with wave.open(str(Path(__file__).with_name('score.wav')),'wb') as f:
    f.setparams((2,2,rate,0,'NONE','NONE'))
    f.writeframes((mix*29500).astype('<i2').tobytes())
