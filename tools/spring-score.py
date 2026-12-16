"""Render the pool guardian's original score with numpy. Pipe the WAV through ffmpeg for the game."""
import numpy as np
import wave

rate=32000
beat=60/168
rng=np.random.default_rng(634)
mix=np.zeros((int((beat*132+2)*rate),2),np.float32)
tau=2*np.pi

def voice(at,duration,note,kind,gain,pan=0):
    start=round(at*beat*rate)
    t=np.arange(int(duration*beat*rate))/rate
    pitch=440*2**((note-69)/12)
    phase=t*pitch
    noise=rng.normal(size=len(t))
    if kind=='lead':
        phase+=0.047*np.sin(tau*5.6*t)*np.minimum(1,t*6)
        tone=sum(np.sin(tau*h*phase)/h**0.95 for h in range(1,12))
        y=np.tanh(1.67*tone+0.47*np.sin(phase*tau*1.005))*np.exp(-t*1.25)
    elif kind=='keys':
        y=sum(np.sin(tau*h*phase*(1+0.00007*h))*np.exp(-t*(4+h*1.55))/h**0.6 for h in range(1,11))
    elif kind=='strings':
        y=sum(np.sin(tau*phase*h*k)/h for h in range(1,7) for k in (0.994,1.005))*np.minimum(1,t*7)*0.52
    elif kind=='bass':
        y=np.tanh(1.7*np.sin(tau*phase)+0.56*np.sin(phase*tau*2)+0.36*np.sin(phase*tau*4))
    elif kind=='guitar':
        phase*=1+pan*0.004
        tone=sum(np.sin(tau*h*phase*k)/h for h in range(1,10) for k in (1,1.501))
        y=np.tanh(2.4*tone)*np.exp(-t*3.7)
        y=np.convolve(y,np.ones(8)/8,'same')
    elif kind=='kick':
        y=np.sin(tau*(49*t+2.32*(1-np.exp(-47*t))))*np.exp(-t*12)+noise*np.exp(-t*310)*0.24
    elif kind=='snare':
        y=(noise*0.47+np.sin(tau*192*t)*0.58)*np.exp(-t*15)
    else:
        y=np.diff(noise,prepend=0)*np.exp(-t*(4 if kind=='crash' else 44))*0.4
    y*=gain*np.minimum(1,t*630)*np.minimum(1,(t[-1]-t)*65)
    mix[start:start+len(t)] += (y[:,None]*[1-pan,1+pan]).astype(np.float32)

# D minor, passing through the relative major and the raised leading tone.
chords=[(38,45,50,53),(34,41,46,50),(36,43,48,52),(33,40,49,52),
        (38,45,50,53),(31,38,46,50),(34,41,46,50),(33,40,49,52)]
melody=[
 [74,77,81,80,81,86,84,81],[82,81,77,74,70,74,77,82],
 [79,76,72,76,79,84,82,79],[81,79,77,76,73,76,69,73],
 [74,81,86,88,89,88,86,81],[82,79,74,70,74,79,82,86],
 [89,86,82,81,79,77,76,74],[73,76,81,85,88,85,81,73]]
for bar in range(32):
    n=bar%8
    b=bar*4
    root,fifth,third,high=chords[n]
    for key in (fifth,third,high):
        voice(b,4.1,key+12,'strings',0.052,0.18)
    for step in range(16):
        pos=b+step/4
        key=(root+12,fifth+12,third+12,high+12,third+12,fifth+12,high+12,third+12)[step%8]
        voice(pos,1.18,key+(12 if bar<4 or bar>=24 else 0),'keys',0.093 if bar<4 else 0.059,-0.44)
        if bar>=4 and step%2==0:
            voice(pos,.48,root+(12 if step in (6,14) else 0),'bass',.215)
            for side in [-.71,.71]:
                voice(pos,.43 if step%4 else .54,root+12,'guitar',.093,side)
            voice(pos,.42,0,'hat',.105,.42)
        if step in ([0,8] if bar<4 else [0,3,6,8,10,11,14]):
            voice(pos,.76,0,'kick',.43)
        if bar>=3 and (step in (4,12) or (n==7 and step>=13)):
            voice(pos,.62,0,'snare',.33,-.1)
    if bar%4==0: voice(b,3,0,'crash',.16,-.24)
    if bar<4: continue
    for step,key in enumerate(melody[n]):
        if bar in range(16,24) and step%2: continue
        when=b+step/2
        length=1.03 if 16<=bar<24 else .54
        voice(when,length,key,'lead',.145,.12)
        if bar>=12:
            harmony=max(p for p in range(key-5,key-2) if p%12 in (0,1,2,4,5,7,9,10))
            voice(when,length,harmony,'keys' if bar<24 else 'lead',.067,-.26)
        voice(when+.75,length,key,'lead',.043,-.48)
for note in (38,50,57,65,74,86):
    voice(128,3,note,'strings',.1)
    voice(128,2.8,note,'keys',.127)
voice(128,2,0,'kick',.5)
voice(128,4,0,'crash',.18)
for delay,gain in [(0.033,.11),(.051,.1),(.176,.13),(.261,.09)]:
    length=int(delay*rate)
    mix[length:]+=mix[:-length,::-1]*gain
mix=np.tanh(mix*1.24)
with wave.open('root-well.wav','wb') as out:
    out.setparams((2,2,rate,0,'NONE','NONE'))
    out.writeframes((mix*30200).astype('<i2').tobytes())
