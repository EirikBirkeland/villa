"""Render Flight of the Pleiades, an original score for the pool at Baan Kaew."""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

RATE = 44100
BPM = 164
BEAT = 60/BPM
FRAMES = round(RATE*49.1)
rng = np.random.default_rng(711197)
drums, low, strings, keys, lead = np.zeros((5, FRAMES, 2), dtype=np.float32)
pi = np.pi
tau = 2*pi


def place(bus, at, samples, gain, pan=0, fade=.008):
    start = round(at*RATE*BEAT)
    y = samples[:FRAMES-start]
    if not len(y):
        return
    length = min(len(y), round(fade*RATE))
    y[-length:] *= np.linspace(1, 0, length)
    y[:32] *= np.linspace(0, 1, 32)
    bus[start:start+len(y)] += (gain*y)[:, None] * np.sqrt([1-pan, 1+pan])


def pluck(at, key, gain, pan, bell=False):
    t = np.arange(round((2.1 if bell else .85)*RATE), dtype=np.float32)/RATE
    pitch = 440 * 2**((key-69)/12)
    p = tau*pitch*t
    if bell:
        y = (np.sin(p) + .42*np.sin(2.006*p) + .23*np.sin(3.34*p)*np.exp(-7*t)
             + .16*np.sin(4.84*p)*np.exp(-11*t))*np.exp(-2.55*t)
    else:
        # A slightly stretched wire harp, with a bright plectrum transient.
        y = sum(np.sin(p*k*(1+.00012*k*k)+k*.18)*np.exp(-t*(5+3*k))/k**.68
                for k in range(1, 8) if k*pitch < 17500)
    place(keys, at, y, gain, pan, .09)


def bow(at, key, beats, gain, pan=0, accent=False):
    t = np.arange(round(RATE*(beats*BEAT+(.032 if accent else .12))), dtype=np.float32)/RATE
    pitch = 440 * 2**((key-69)/12)
    p = tau*pitch*t
    phase = rng.uniform(0,tau)
    vib = .25*np.sin(tau*5.72*t+phase)*np.minimum(1,7*t)
    y = 0
    for detune in (.9948, 1.0042, 1.0001):
        a = p*detune + vib*(1+(detune-1)*100) + .11*np.sin(21*t+detune*746)
        y += sum(np.sin(k*a+k*phase)/k**.98 for k in range(1,10))
    y *= np.minimum(1, t*(130 if accent else 11))
    y *= np.exp(-t*13.5) if accent else .85+.15*np.sin(8*t+phase)
    place(strings,at,y,gain/1.85,pan,.04 if accent else .16)


def guitar(at, key, beats, gain, pan, bend=0, second=False):
    t = np.arange(round(RATE*(beats*BEAT+.031)), dtype=np.float32)/RATE
    pitch = 440*2**((key-69)/12)
    # A scooped entry for sustained notes. The pitch settles before the
    # hand vibrato starts. A quieter second player takes the harmony.
    approach = .022 + .022*abs(bend)
    p = pitch*(t + (2**(bend/12)-1)*approach*(1-np.exp(-t/approach)))
    p += .057*np.minimum(1,t*5)**2*np.sin(tau*(5.71 if second else 6.11)*t)
    a = tau*p
    wire = (np.sin(a) + .49*np.sin(2*a+.35) + .38*np.sin(3*a-.73)
            + .21*np.sin(4.008*a+.78) + .13*np.sin(6*a)*np.exp(-7*t))
    y = np.tanh(1.78*wire+.38*np.sin(a*.998))*.88+.15*np.sin(1.003*a)
    # Round the top octave and leave room for the bell attack.
    y = np.convolve(y,np.hanning(12)/5.5,mode='same')
    y *= (.79+.21*np.exp(-t*6))*np.minimum(1,t*260)
    place(lead,at,y,gain,pan,.047)


def bass(at, key, beats, gain):
    t = np.arange(round(RATE*beats*BEAT), dtype=np.float32)/RATE
    p = tau*440*2**((key-69)/12)*(t+.00025*(1-np.exp(-145*t)))
    a = np.sin(p)+.39*np.sin(2*p)+.27*np.sin(3*p)+.25*np.sin(5*p)*np.exp(-26*t)
    y = np.tanh(1.47*a)*np.exp(-1.22*t)
    place(low,at,y,gain,0,.025)


def chord(at, key, beats, gain):
    t = np.arange(round(RATE*beats*BEAT), dtype=np.float32)/RATE
    for pan in (-.75,.75):
        p = tau*t*440*2**((key-69)/12)*(1+.004*pan)
        a = sum(np.sin(p*k*ratio)/k for k in range(1,8) for ratio in (1,1.499))
        y = np.tanh(a*2.4)*np.exp(-2.57*t)*np.minimum(1,400*t)
        place(low,at,np.convolve(y,np.ones(11)/11,'same'),gain,pan,.023)


def percussion(at, kind, gain, pan=0, pitch=110):
    duration = dict(kick=.39, snare=.35, hat=.093, ride=.36,
                    crash=2.25, tom=.85, rise=1.36)[kind]
    t = np.arange(round(RATE*duration), dtype=np.float32)/RATE
    hiss = rng.standard_normal(len(t),dtype=np.float32)
    air = np.diff(hiss,prepend=0)
    if kind=='kick':
        y = np.sin(tau*(50*t+2.85*(1-np.exp(-39*t))))*np.exp(-12*t)+.24*hiss*np.exp(-330*t)
    elif kind=='snare':
        membrane = np.sin(tau*(178*t+.48*(1-np.exp(-117*t))))
        shell = .39*np.sin(tau*327*t)+.19*np.sin(tau*516*t)
        wires = np.convolve(hiss,[.18,.32,.32,.18],'same')+.13*air
        y = (.81*membrane+shell)*np.exp(-23*t)+wires*np.exp(-15*t)
    elif kind=='tom':
        p = tau*(pitch*t+.52*(1-np.exp(-42*t)))
        y = (np.sin(p)+.39*np.sin(1.534*p)+.14*np.sin(2.009*p))*np.exp(-7*t)+hiss*.22*np.exp(-55*t)
    else:
        metal = sum(np.sin(t*tau*f) for f in [3175,4259,5107,7341,8298])
        rate = dict(hat=57, ride=13, crash=3.1, rise=3.5)[kind]
        y = (.38*air+.11*hiss+.046*metal)*np.exp(-rate*t)
        if kind=='rise':
            y = y[::-1].copy()
    place(drums,at,y,gain,pan,.012)


# Each two-beat voicing gives the bass, three string parts and one
# extended chord tone for the harp. The last eight bars rise a minor third.
harmony = {
    'e': (40,55,59,64,66), 'e7':(40,55,59,62,64), 'e/G':(43,55,59,64,67),
    'B':(35,54,59,63,66), 'B7':(35,57,59,63,66), 'B9':(35,57,60,63,66),
    'c/B':(35,55,60,64,67), 'C':(36,55,60,64,67), 'C7+':(36,55,59,64,67),
    'a':(33,52,57,60,64), 'a7':(33,55,57,60,64), 'D':(38,54,57,62,66),
    'D7':(38,54,57,60,62), 'D/F':(42,54,57,62,69), 'G':(43,55,59,62,67),
    'f0':(42,54,57,60,64), 'A7':(33,55,57,61,64), 'D9':(38,54,60,63,69),
    'g':(43,58,62,67,69), 'g/B':(34,55,58,62,67), 'Eb':(39,55,58,63,67),
    'Eb7+':(39,55,58,62,67), 'c':(36,55,60,63,67), 'c7':(36,58,60,63,67),
    'F7':(41,57,60,63,65), 'F/A':(33,57,60,65,72), 'a0':(33,55,60,63,69),
    'Ds':(38,55,57,62,67), 'g/D':(38,55,58,62,67), 'G2':(31,55,59,62,67),
}
score = [
    'e e7','c/B B7','a7 f0','B B9',
    'e e','C7+ C','a7 D7','B B7',
    'e/G e7','D/F D','C a','f0 B9',
    'G G','D/F D','e e7','C A7',
    'a D7','G C','f0 B7','e D9',
    'g g','Eb7+ Eb','c7 F7','D D7',
    'g/B g','F/A F7','Eb c','a0 D9',
    'g Eb','c a0','Ds D9','g G2',
]

# Melodies are written in sixteenth-note units. A minus sign denotes
# a rest. The repeated fifth and the high sigh answer each other.
theme = [
    '76:3 83:5 81:2 79:2 78:2 76:2',
    '76:3 83:3 84:3 83:1 81:2 79:2 76:2',
    '72:2 76:2 81:3 79:1 78:3 74:1 76:2 78:2',
    '75:5 71:1 72:1 74:1 75:2 78:2 81:3 78:1',
    '79:3 83:5 88:3 86:1 83:2 79:2',
    '81:3 86:3 90:2 88:2 86:2 81:2 78:2',
    '79:4 76:2 72:2 81:3 79:1 76:2 72:2',
    '78:3 76:1 72:2 69:2 75:3 78:1 83:2 87:2',
]
counter = [
    '67:3 71:5 72:2 71:2 69:2 67:2',
    '67:3 79:3 76:3 74:1 76:2 72:2 67:2',
    '69:2 72:2 76:3 74:1 69:3 66:1 67:2 69:2',
    '66:5 63:1 64:1 66:1 66:2 71:2 75:3 71:1',
    '76:3 79:5 83:3 83:1 79:2 76:2',
    '78:3 81:3 86:2 84:2 81:2 78:2 74:2',
    '76:4 72:2 67:2 76:3 76:1 72:2 69:2',
    '72:3 69:1 69:2 66:2 66:3 71:1 75:2 78:2',
]
bridge = [
    '86:6 83:2 79:4 78:2 79:2',
    '81:5 78:1 74:2 81:4 83:2 86:2',
    '88:6 86:2 83:4 79:2 76:2',
    '84:4 79:2 76:2 85:4 88:2 85:2',
]
solo = [
    [84,83,81,76,72,76,81,84,90,88,86,81,78,81,84,86],
    [83,81,79,74,71,74,79,83,88,86,84,79,76,79,83,84],
    [81,79,78,76,72,76,78,81,87,84,83,81,78,75,71,69],
    [67,71,76,79,83,79,76,71,69,72,75,78,81,84,87,90],
]
coda = [
    '91:5 89:1 87:2 86:3 82:1 79:2 82:2',
    '84:4 79:2 75:2 81:4 79:2 75:2',
    '79:4 81:2 86:2 90:4 87:2 90:2',
    '91:8 83:8',
]


def phrase(bar, notes, transpose=0, harmony=False):
    step = 0
    for event in notes.split():
        key, count = (int(x) for x in event.split(':'))
        at = 4*bar + step/4
        step += count
        if key < 0:
            continue
        key += transpose
        if harmony:
            guitar(at+.011,key,count/4,.067,-.38,0,True)
        else:
            bend = -1.65 if (count>3 or (bar>=20 and count>=3)) else -.12
            guitar(at,key,count/4,.169,.085,bend)
            if count>2:
                pluck(at,key,.053,-.27,True)
            if bar>=20 or 12<=bar<16:
                bow(at,key-12,count/4,.073,.31)
    assert step==16


def orchestra(bar):
    b=bar*4
    for half, name in enumerate(score[bar].split()):
        at=b+2*half
        root, a, c, e, top = harmony[name]
        length=4.15 if bar==31 and half else 2
        for n,p in zip((a,c,e),(-.68,.47,-.14)):
            bow(at,n,length,.057 if bar<12 else .066,p)
        if bar in (0,1,2,3,12,13,14,15,28,29,30,31):
            bow(at,root+12,length,.063,.22)
        if bar==31:
            for k,n in enumerate((root,root+12,a,c,e,top,top+12)):
                pluck(at+.05*k,n,.115,(k-3)*.19,True)
            bass(at,root,2.1,.249)
            continue
        harp = [a,c,e,c,top,e,c,e] if half==0 else [a,c,e,top,e+12,top,e,c]
        if 12<=bar<=15:
            harp = [a,c,e,top,e+12,top,e,c]
        for step,n in enumerate(harp):
            beat=at+step/4
            pan=(-.59 if half==0 else .49)+.14*np.sin((step+bar)*.77)
            gain=.091 if bar<4 or 12<=bar<=15 else .062
            if 16<=bar<=19:
                gain=.036
            pluck(beat,n+(12 if bar<4 or bar>=20 else 0),gain,pan)
            if step==4 or (bar<4 and step in (0,6)):
                pluck(beat,n+12,gain*.57,-pan,True)
            if step in (0,3,6) and bar not in (0,1,12,13):
                bow(beat,(c if step==3 else a)-12,.37,.097,-.23,True)
        if bar<2:
            bass(at,28 if not bar else 35,1.8,.21)
        elif 12<=bar<16:
            for k in (0,3,6):
                bass(at+k/4,root+12*(k==6),.7 if k!=6 else .44,.236)
                if k==0:
                    chord(at,root+12,1.82,.067)
        else:
            pattern=(0,2,4,6,7) if (bar+half)%3==0 else (0,2,4,6)
            for k in pattern:
                sustain=.218 if k==7 or (k==6 and len(pattern)==5) else .47
                bass(at+k/4,root+(12 if k==6 else 0),sustain,.234 if k%4==0 else .196)
            for k in ((0,3,6) if half==0 else (0,2,4,6)):
                chord(at+k/4,root+12,.51 if k==0 else .37,.079 if k==0 else .06)


def kit(bar):
    b=bar*4
    if bar in (0,2,4,8,12,16,20,24,28,31):
        percussion(b,'crash',.157,-.41)
    if bar==31:
        percussion(b,'kick',.66)
        percussion(b,'tom',.34,.23,73)
        percussion(b+2,'kick',.53)
        percussion(b+2,'crash',.14,.37)
        return
    if bar in (2,11,19,30):
        percussion(b,'rise',.139,.37)
    if bar<4:
        for step in ((0,6,12) if bar<2 else (0,3,6,8,14)):
            percussion(b+step/4,'kick',.53)
            percussion(b+step/4,'tom',.23,-.37,82)
        if bar==3:
            for step in range(4,16):
                percussion(b+step/4,'snare',.10+.021*step,-.16)
        return
    if 12<=bar<16 or bar>=28:
        kicks=(0,3,6,10,11,14)
        snares=(8,)
    else:
        kicks=((0,3,6,8,10,11,14),(0,2,3,6,7,8,11,14,15),(0,3,5,6,8,10,13,14))[bar%3]
        snares=(4,12)
    for step in kicks:
        percussion(b+step/4,'kick',.55 if step%4==0 else .455)
    for step in snares:
        percussion(b+step/4,'snare',.407,-.1)
    for step in range(0,16,2):
        kind = 'ride' if step%4==2 and (bar>=16 or bar%2) else 'hat'
        percussion(b+step/4,kind,.11 if step%4==0 else .072,.46)
    if bar in (7,11,15,19,23,27,30):
        for i,k in enumerate((9,10,12,13,14,15)):
            percussion(b+k/4,'tom',.29 if i%2 else .24,.46-.16*i,(192,177,141,122,96,78)[i])
        percussion(b+3.75,'snare',.32,-.11)


for bar in range(32):
    orchestra(bar)
    kit(bar)
for i,line in enumerate(theme):
    phrase(4+i,line)
    if i>=4:
        phrase(4+i,counter[i],0,True)
    phrase(20+i,line,3)
    phrase(20+i,counter[i],3,True)
for i,line in enumerate(bridge):
    phrase(12+i,line)
for i,run in enumerate(solo):
    for j,n in enumerate(run):
        at=64+i*4+j/4
        guitar(at,n,.244,.153,.18 if j<8 else -.19)
        pluck(at,n-12,.087,.52 if j>=8 else -.49)
        if j%2==0:
            bow(at,n-12,.42,.091,-.25,True)
for i,line in enumerate(coda):
    phrase(28+i,line)
for i,(at,n) in enumerate(((0,76),(1,83),(3,81),(4,79),(6,78),(8,76),(9,72),(10,69),(12,71),(14,75),(15,78))):
    pluck(at,n,.166,.28*(-1)**i,True)
    bow(at,n-12,.92 if i%2==0 else 1.7,.108,.12)
for k,n in enumerate([71,75,78,81,83,87,90,93]):
    guitar(14+k/4,n,.25,.094+k*.008,-.31)
for k,n in enumerate((67,71,74,79,83,86,91)):
    pluck(126+k/5,n,.118,-.59+k*.2,True)


def rms(x):
    return np.sqrt(np.mean(x*x))


def echo(bus, pattern):
    wet=np.zeros_like(bus)
    for delay,gain in pattern:
        n=round(delay*RATE)
        wet[n:] += bus[:-n,::-1]*gain
    return bus+wet


print("RMS before mastering",[(name,round(float(rms(bus)),3)) for name,bus in
    zip(('kit','bass','strings','harp','guitar'),(drums,low,strings,keys,lead))])
mix = (echo(drums,[(.039,.08),(.066,.063)]) + low
       + echo(strings,[(.017,.22),(.047,.15),(.089,.094)])
       + echo(keys,[(BEAT*.75,.22),(BEAT*1.5,.135)])
       + echo(lead,[(.019,.16),(BEAT*.75,.197),(BEAT*1.5,.086)]))
# Diffuse reflections of the melodic instruments. Each side of the
# room has a different impulse response, with a short predelay.
def room(source):
    frame = 65536
    n = np.arange(frame)
    decay = np.exp(-5.8*n/frame)
    decay[:1350] = 0
    impulse = rng.normal(size=(frame,2))*decay[:,None]
    for channel in range(2):
        # Darken the tail so the harp attack remains distinct.
        impulse[:,channel] = np.convolve(impulse[:,channel],np.hanning(10)/4.5,'same')
    impulse /= np.sqrt((impulse**2).sum(axis=0))
    impulse = np.fft.rfft(impulse,n=2*frame,axis=0)
    wet = np.zeros_like(source)
    for begin in range(0,len(source),frame):
        block = np.fft.rfft(source[begin:begin+frame],n=2*frame,axis=0)
        reflected = np.fft.irfft(block*impulse,axis=0)
        length = min(2*frame,len(source)-begin)
        wet[begin:begin+length] += reflected[:length]
    return wet


mix += room(.115*lead+.094*strings+.084*keys+.034*drums)
# Remove the small DC bias from the asymmetric guitar waveform with a
# first-order high pass. Carry the filter state across each block.
def remove_dc(source):
    size = 4096
    pole = np.exp(-tau*24/RATE)
    weights = pole**np.arange(1,size+1)[:,None]
    state = np.zeros(2)
    for start in range(0,len(source),size):
        block = source[start:start+size]
        w = weights[:len(block)]
        lowpass = ((1-pole)*np.cumsum(block/w,axis=0)+state)*w
        state = lowpass[-1]
        block -= lowpass


remove_dc(mix)
dynamics = np.interp(np.arange(FRAMES)/(RATE*BEAT),
    [0,6,12,15,15.94,16,20,46,48,57,64,76,80,93,100,112,117,124,126,130],
    [.70,.83,.91,.93,.72,1.13,1.05,1,.84,.91,.99,.94,1.13,1.08,1.07,1.11,1.00,1.02,.94,.93])
mix = np.tanh(.82*mix*dynamics[:,None])
mix[-RATE*2:] *= np.cos(np.linspace(0,pi/2,RATE*2))[:,None]**2
mix *= .685/np.max(np.abs(mix))
out = Path(__file__).resolve().parents[2]/"sounds/guardians/manta-a.mp3"
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(RATE),'-ac','2','-i','-',
                '-c:a','libmp3lame','-b:a','192k','-threads','1','-metadata','title=Flight of the Pleiades',
                str(out)],input=mix.astype('<f4').tobytes(),check=True)
