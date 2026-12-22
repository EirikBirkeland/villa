"""Render Break the Iron Crown for the Cinder King, with no recorded samples."""
import os
import subprocess
from pathlib import Path

for variable in ("OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "OMP_NUM_THREADS"):
    os.environ[variable] = "1"
import numpy as np

rate = 44100
beat = 60 / 163
seconds = 49.1
length = round(rate * seconds)
tau = 2 * np.pi
rng = np.random.default_rng(19217)
output = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "tiger-b.mp3"

# Separate tracks for the two guitar cabinets, bass, hall and close microphones.
def track():
    return np.zeros((length, 2), np.float32)


rhythm, bass, lead, violin, keys, strings, drum, cymbal = [track() for _ in range(8)]


def add(channel, at, signal, pan=0, spread=.002):
    start = max(0, round((at * beat + rng.uniform(-spread, spread)) * rate))
    n = min(len(signal), length - start)
    if n > 0:
        channel[start:start+n] += signal[:n, None] * np.sqrt([1-pan, 1+pan])


def times(beats):
    return np.arange(round(rate * beats * beat)) / rate


def pitch(note):
    return 440 * 2**((note - 69) / 12)


def shape(t, attack, release):
    return np.clip(t / attack, 0, 1) * np.clip((t[-1] - t) / release, 0, 1)


def noise(t):
    return rng.standard_normal(size=len(t))


def equalize(x, response):
    # Interpolate the filter curve on a logarithmic frequency axis.
    n = 1 << (len(x)-1).bit_length()
    f = np.fft.rfftfreq(n, 1 / rate)
    db = np.interp(np.log1p(f), np.log1p(response[::2]), response[1::2])
    a = np.fft.rfft(x, n)
    return np.fft.irfft(a * 10**(db / 20), n)[:len(x)]


def chord(at, beats, note, gain, muted=False, fifth=7):
    # Two independently plucked power chords. Let the thick strings pull sharp
    # at the pick, then damp the bridge harder for palm-muted notes.
    t = times(beats)
    pick = np.exp(-t*112)
    for side in (-1, 1):
        signal = np.zeros_like(t)
        for k, interval in enumerate([0, fifth, 12]):
            f = pitch(note+interval+rng.uniform(-.035, .035)+side*.023)
            dt = np.maximum(t - k*.0027, 0)
            phase = tau*f*(dt+.00093*(1-np.exp(-47*dt)))
            string = sum(level*np.sin(h*phase*(1+.000077*h*h))*np.exp(-2*h*dt)
                         for h, level in enumerate((0, .7, -.48, .56, -.22, .23, -.19, .11)))
            signal += string * (1 if k == 0 else .59 if k == 1 else .28)
        signal += noise(t)*pick*.195
        distorted = np.tanh(signal*(4.7 if muted else 3.6)+.11) - .08
        decay = 11.8 if muted else .73
        out = distorted * shape(t,.0013,.012) * (np.exp(-decay*t)+.21*pick)
        add(rhythm, at+(.008 if side>0 else 0), out*gain, side*.91, .003)


def low(at, beats, note, gain):
    t = times(beats)
    w = tau*pitch(note)*(t+.00039*(1-np.exp(-83*t)))
    dry = np.sin(w)+.45*np.sin(2*w+.1)+.21*np.sin(4*w)+.13*np.sin(5*w)
    y = .65*dry+.57*np.tanh(3*dry)
    add(bass, at, gain*y*shape(t,.0016,.013)*np.exp(-1.13*t))


def solo(at, beats, note, gain, bow=False, pan=.05, bend=0):
    # Small scoops on sustained notes, followed by delayed hand vibrato.
    t = times(beats+.056)
    vib = (.2 if bow else .267)*np.sin(tau*rng.uniform(5.13,6.24)*t)
    vib *= np.clip(6.8*(t-.067), 0, 1)
    semitones = bend*np.exp(-t*29)+vib+rng.uniform(-.028,.028)
    phase = tau*np.cumsum(pitch(note+semitones))/rate
    if bow:
        # Sawtooth harmonics broken by the position of the bow on the string.
        pressure = .106+rng.uniform(.012,.051)
        y = sum(np.sin(h*phase)*np.sin(np.pi*h*pressure)/h**.93
                for h in range(1, min(29, int(16500/pitch(note)))))
        y += .022*noise(t)*(.51+np.exp(-40*t))
        y *= shape(t,.014,.032)*(.97+.17*np.cos(17*t))*np.exp(-.33*t)
        add(violin, at, gain*y, pan)
    else:
        pick = .1*noise(t)*np.exp(-t*240)
        harmonic = .31*np.sin(2*phase-.78) + .31*np.sin(3*phase+.26)*np.exp(-2*t)
        y = np.tanh(2.73*(np.sin(phase)+harmonic+pick))+.24*np.sin(phase)
        y *= shape(t,.003,.029)*np.exp(-.46*t)
        add(lead, at, gain*y, pan)


def choir(at, beats, note, gain, pan):
    t = times(beats+.28)
    w = tau*pitch(note)*t
    pad = sum(np.sin(h*(w*spread+.046*np.sin(29*t)) + h*.79) / h
              for spread in (.9943,1.0036) for h in range(1,9))
    pad *= shape(t,min(.17,beats*beat*.32),.137)
    add(strings, at, gain*pad, pan, .006)


def pluck(at, beats, note, gain, pan, bell=False):
    t = times(beats)
    w = tau*pitch(note)*t
    if bell:
        y = sum(g*np.cos(w*ratio)*np.exp(-t*ratio*1.3)
                for g, ratio in [(1,1),(.46,2.003),(.41,2.687),(.39,4.066),(.35,5.412),(.19,7.81)])
    else:
        y = sum(np.sin(w*h*(1+.00019*h*h)) * np.exp(-t*(5.6+1.68*h))/h**.59
                for h in range(1,13))
    add(keys, at, gain*y*shape(t,.0017,.034),pan)


def kick(at, gain):
    t = times(.83)
    body = np.sin(tau*(50*t+2.9*(1-np.exp(-42*t))+.38*(1-np.exp(-363*t))))
    head = .35*noise(t)*np.exp(-302*t)+.24*np.sin(tau*2514*t)*np.exp(-620*t)
    y = (np.tanh(1.48*body)*np.exp(-16*t)+head)*shape(t,.0006,.019)
    add(drum, at, gain*y, spread=.0011)


def snare(at, gain):
    t = times(1.03)
    shell = np.sin(tau*(184*t+1.11*(1-np.exp(-73*t))))
    shell += .44*np.sin(tau*315*t)+.18*np.sin(tau*488*t+.43)
    wires = noise(t)
    ring = equalize(wires, [0,-40,500,-22,1750,1,3300,-4,6500,-2,12000,-13,19000,-28])
    attack = .82*shell*np.exp(-23*t)+.71*ring*np.exp(-14*t)
    add(drum, at, gain*shape(t,.00084,.022)*np.tanh(1.62*attack),-.08)


def tom(at, index, gain):
    t = times(1.33)
    w = tau*((165-27*index)*t+1.29*(1-np.exp(-44*t)))
    y = (np.sin(w)+.37*np.sin(1.62*w)+.22*np.sin(2.21*w))*np.exp(-9*t)
    add(drum, at, gain*(y+.22*noise(t)*np.exp(-103*t))*shape(t,.001,.04),index*.25-.42)


def metal(at, strength, pan, decay):
    t = times(min(6,14/decay))
    stick = sum(np.sin(tau*t*f) for f in [3641,5403,6207,8044,8802])*.106
    y = (noise(t)+stick)*(.68+.35*np.exp(-127*t))*np.exp(-decay*t)
    add(cymbal, at, strength*y*shape(t,.0012,.033),pan)


def roll(bar):
    for i, step in enumerate([8,9,10,12,13,14,15]):
        at = 4*bar+step/4
        if i<2:
            snare(at,[.57,.31][i])
        else:
            tom(at,[0,0,1,1,2,2,3][i],.49 if i%2 else .56)


# E minor. The inner voices move by step above the pedal as the tiger rises.
# Each row gives the guitar root, three string parts and the broken chord.
harmony = {
    "e": (40,(55,59,64),(52,55,59,64,67)),
    "f": (40,(53,57,60),(53,57,60,65,69)),
    "c": (48,(55,60,64),(48,55,60,64,67)),
    "a": (45,(57,60,64),(52,57,60,64,69)),
    "b": (47,(54,59,63),(51,54,59,63,66)),
    "d": (38,(54,57,62),(50,54,57,62,66)),
    "g": (43,(55,59,62),(50,55,59,62,67)),
    "x": (42,(54,57,60),(54,57,60,63,66)),
    "E": (40,(56,59,64),(52,56,59,64,68)),
}
bars = "e f c b  e c a b e c xb eb  c d g b  e a d g c a x b  e c a b ce  e xb bE".split()


def chord_at(bar, step):
    name = bars[bar]
    kind = name[0 if step<8 else -1]
    return kind, *harmony[kind]


for bar in range(32):
    b = 4*bar
    intro = bar<4
    bridge = 12<=bar<16
    coda = bar>=29
    fill = bar in (3,11,15,23,28)
    for half in ([0,8] if len(bars[bar])==2 else [0]):
        if bar==31 and half==8:
            break
        key, root, pad, arp = chord_at(bar,half)
        duration = 2 if len(bars[bar])==2 else 4
        for i, note in enumerate(pad):
            choir(b+half/4,duration,note,.085 if bridge or intro else .058,(i-1)*.67)
        if not coda:
            choir(b+half/4,duration,pad[0]+12,.053,-.3)
    if bar>=31:
        continue
    # Harpsichord answers the guitars from across the stereo field.
    for step in range(16):
        at = b+step/4
        key, root, pad, arp = chord_at(bar,step)
        if bar<=1:
            root=40
        if intro or bridge or 20<=bar<24 or coda or (bar<12 and step%2==1):
            pattern = [0,2,1,2,3,2,4,3,2,1,3,2,1,2,0,1]
            note=arp[pattern[step]]+(12 if intro or coda else 0)
            strength=.132 if intro or coda else .085
            pluck(at,1.09,note,strength*(.83 if step%2 else 1),-.53)
        if intro:
            if step in (0,6,10,14) or (bar==3 and step in (12,13,15)):
                low(at,.48 if bar==3 and step>=10 else .947,root-12,.306)
                if step==0 or bar==3:
                    chord(at,1.18 if step==0 else .232,root,.252,step!=0)
                tom(at,3 if step==0 else (step//3)%3,.41)
            if step in (0,8):
                kick(at,.76)
            if step==0:
                pluck(at,5.91,pad[2]+12,.18,.34,True)
            continue
        if bar<12 or 24<=bar<=28:
            gallop = [0,2,3,4,6,7,8,11,12,14,15] if bar%2==0 else [0,3,4,6,7,8,10,11,12,14]
            kicks = [0,2,3,6,7,8,10,11,14] if bar%2==0 else [0,2,3,5,7,8,10,12,14,15]
        elif bridge or coda:
            gallop = [0,6,8,11,14] if not coda else [0,8,12]
            kicks = [0,3,6,10,12,14]
        else:
            gallop = [0,2,4,6,8,10,11,12,14,15]
            kicks = list(range(0,16,1 if bar in (17,19,21,22) else 2))
        if fill and step>=8:
            gallop = [8,12]
            kicks = [8,10,12,14]
        if step in gallop:
            mute = step not in (0,8) and not bridge and not coda
            if bridge or coda:
                gate = 1.36 if step in (0,8) else .49
            elif fill and step>=8:
                gate=.63
            else:
                gate=.228 if step+1 in gallop or step%2 else .464
            chord(at,gate,root,.228 if mute else .279,mute,6 if key=="x" else 7)
            low(at,gate,root-12,.304 if step%2 else .353)
        if step in kicks:
            kick(at,.707 if step%2 else .856)
        if fill and step>=8:
            continue
        if step in ([8] if bridge or coda else [4,12]):
            snare(at,.667)
        if step%2==0:
            metal(at,.089 if step%4 else .123, .47 if bar%4<2 else -.47, 11 if step==6 else 34)
    if fill:
        roll(bar)
    if bar in [0,2,4,6,8,12,16,20,22,24,26,28,29]:
        metal(b,.194, .52 if bar%4 else -.55,2.79)
    if bar in [5,9,17,19,25,27]:
        metal(b+2,.143,.61,3.8)

# Notes and gates in sixteenths. A zero pitch is a rest. The first descending
# answer takes the tune to A minor. The second stretches it over the dominant.
theme = [
 [(71,3),(76,1),(75,2),(76,2),(79,3),(78,1),(76,4)],
 [(79,3),(76,1),(72,2),(71,1),(72,1),(74,2),(76,4),(79,2)],
 [(81,4),(79,2),(78,2),(76,3),(72,1),(69,2),(72,2)],
 [(71,5),(0,1),(66,2),(69,2),(68,1),(69,1),(71,2),(75,2)],
 [(71,3),(76,1),(75,2),(76,2),(83,3),(81,1),(79,4)],
 [(84,3),(83,1),(79,4),(76,3),(79,1),(78,2),(76,2)],
 [(75,2),(78,2),(81,2),(84,2),(83,2),(81,1),(78,1),(75,2),(71,2)],
 [(76,5),(79,1),(78,1),(76,1),(75,4),(0,2),(71,2)],
]
bridge_tune = [
 [(72,6),(74,2),(76,4),(79,4)],
 [(78,6),(76,2),(74,4),(69,4)],
 [(71,2),(74,2),(79,6),(78,2),(76,2),(74,2)],
 [(75,6),(78,2),(83,4),(81,2),(78,2)],
]
# Four bars of sixteenth-note bariolage, answered by the electric guitar in
# triplets. The outer voices enter together on the last diminished sweep.
runs = [
 [76,71,79,71,83,71,79,71,76,71,79,83,88,83,79,76],
 [81,76,84,76,88,76,84,76,81,76,84,81,76,72,71,69],
 [74,69,78,69,81,69,78,69,74,78,81,86,90,86,81,78],
 [79,74,83,74,86,74,83,74,79,78,79,83,86,83,79,74],
 [72,76,79,84,83,79,76,79,84,88,84,79],
 [69,72,76,81,84,88,93,88,84,81,76,72],
 [66,69,72,75,78,81,84,87,90,87,84,81,78,75,72,69],
 [71,75,78,81,83,81,78,75,71,75,78,83,87,83,81,78],
]


def phrase(bar, line, gain, bow=False, offset=0, pan=.08):
    step=0
    for note, gate in line:
        if note:
            solo(bar*4+step/4, .956*gate/4, note+offset, gain, bow, pan,
                 -.71 if gate>=4 else -.148)
        step+=gate
    assert step==16, bar


# Distant opening statement, reinforced on the emergence at 5.89 seconds.
phrase(0,[(59,6),(64,2),(63,4),(64,4)],.151,True,0,.31)
phrase(1,[(65,6),(69,2),(72,4),(69,4)],.161,True,0,.31)
phrase(2,[(67,6),(72,2),(76,4),(79,4)],.184,True,0,.31)
phrase(3,[(78,4),(75,4),(71,2),(75,2),(78,2),(81,2)],.225,True,0,.31)
for i,line in enumerate(theme):
    phrase(4+i,line,.227,False,0,.109)
    if i in (2,3,5,6,7):
        phrase(4+i,line,.194,True,-12,-.353)
for i,line in enumerate(bridge_tune):
    phrase(12+i,line,.317,True,0,-.121)
    phrase(12+i,line,.15,False,-12,.32)
for i,run in enumerate(runs):
    for j,note in enumerate(run):
        spacing=4/len(run)
        at=(16+i)*4+spacing*j
        if i<4 or i>=6:
            solo(at,spacing*.904,note,.317 if i<4 else .178,True,-.19)
        if i>=4:
            solo(at,spacing*.922,note-12 if i>=6 else note,
                 .24 if i<6 else .215,False,.14)
    if i<4:
        solo((16+i)*4,1.78,[64,69,66,67][i],.135,False,.571,-.84)
# Recapitulation in parallel thirds and sixths.
for i,line in enumerate(theme[:4]):
    phrase(24+i,line,.227,False,0,.139)
    scale = [0,2,4,6,7,9,11] + ([3] if i==3 else [])
    counter = [(max(n for n in range(note-5,note-2) if n%12 in scale) if note else 0,gate)
               for note,gate in line]
    phrase(24+i,counter,.25,True,0,-.31)
for i,line in enumerate([
    [(84,4),(83,2),(79,2),(76,4),(83,4)],
    [(88,6),(86,2),(83,2),(79,2),(76,4)],
    [(81,3),(78,1),(75,2),(72,2),(71,4),(75,4)],
    [(78,3),(75,1),(71,2),(83,2),(0,8)],
]):
    phrase(28+i,line,.221,False,0,.107)
    phrase(28+i,line,.194,True,-12,-.26)

# The last dominant lasts two beats. A major third rings out over
# open E strings at the moment the head goes under.
for at in [124,125.5]:
    chord(at,.88,47,.316)
    low(at,.94,35,.37)
    snare(at,.603)
    kick(at,.861)
for note in (52,59,64,68,71,76,88):
    pluck(126,7,note,.122,rng.uniform(-.54,.54),True)
    choir(126,6.7,note,.059,rng.uniform(-.63,.63))
chord(126,5.36,40,.323)
low(126,4.56,28,.433)
solo(126,5.22,76,.218,False,.134,-1)
kick(126,.926)
metal(126,.223,-.432,2.29)
metal(126,.166,.53,2.86)

# Roll off the guitar cabinet above its cone breakup, leave room for the
# harpsichord transients and cut the subsonic component of the kick.
cab = [0,-45,51,-25,90,-3,127,1,230,-2,487,-6,920,-1,1360,1,1660,-3,
       2410,1,3100,-3,3740,-1,4830,-9,6470,-22,10000,-39,20500,-55]
for side in range(2):
    rhythm[:,side] = equalize(rhythm[:,side],cab)
    lead[:,side] = equalize(lead[:,side],cab)
    violin[:,side] = equalize(violin[:,side],
        [0,-47,162,-4,283,2,361,-3,480,3,688,-2,946,1,1720,-2,2740,1,4210,-5,7400,-12,18400,-31])
    bass[:,side] = equalize(bass[:,side],[0,-55,25,-10,44,0,95,-1,164,-4,360,-8,1040,-6,3200,-26])
    drum[:,side] = equalize(drum[:,side],[0,-51,31,-10,50,0,183,0,672,-3,3140,1,9800,-1,17000,-13])
    cymbal[:,side] = equalize(cymbal[:,side],
        [0,-56,1190,-23,2820,-13,4430,-6,7450,0,10600,-2,16100,-10,19200,-29])

# Short stereo early reflections followed by a diffuse, damped hall tail.
melody=lead+violin
hall=melody+.67*strings+.78*keys+.48*drum+.24*rhythm
space=track()
for ms,gain in [(23,.126),(48,.112),(86,.087),(117,.061)]:
    n=round(ms*.001*rate)
    space[n:]+=hall[:-n,::-1]*gain
for ms,gain in [(beat*.75,.178),(beat*1.5,.092)]:
    n=round(ms*rate)
    space[n:]+=melody[:-n,::-1]*gain
for side in range(2):
    t=times(4)
    ir=noise(t)*shape(t,.074,.1)*np.exp(-t*4.38)
    ir=equalize(ir,[0,-40,174,-7,660,-1,2110,-3,5600,-13,9900,-27])
    ir*=.151/np.sqrt(np.sum(ir**2))
    n=1<<(length+len(t)-1).bit_length()
    space[:,side]+=np.fft.irfft(np.fft.rfft(ir,n)*np.fft.rfft(hall[:,side],n),n)[:length]

# Drop the band behind the lyrical bridge, then bring it up in stages.
beat_number = np.arange(length)/(rate*beat)
band = np.interp(beat_number,[0,8,15.5,16,47.9,48,58,63.8,64,96,114,116,125,126],
                 [.716,.773,.941,1,.978,.717,.798,.91,1,1.02,1.069,.837,.878,1.04])
mix=(rhythm+.912*bass+.87*strings+drum+1.33*cymbal)*band[:,None]
mix+=melody+keys+space
mix=np.tanh(.471*mix)
mix*=.665/np.max(np.abs(mix))
mix[-round(rate*1.62):]*=np.cos(np.linspace(0,np.pi/2,round(rate*1.62)))[:,None]**2
output.parent.mkdir(parents=True,exist_ok=True)
subprocess.run([
    "ffmpeg","-loglevel","error","-y","-f","f32le","-ar",str(rate),"-ac","2","-i","pipe:0",
    "-codec:a","libmp3lame","-b:a","192k","-threads","1","-metadata","title=Break the Iron Crown",str(output)
],input=mix.astype("<f4").tobytes(),check=True)
