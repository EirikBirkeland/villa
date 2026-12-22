"""Render Hoarfrost Pursuit, the Winter Huntress's score, with numpy and ffmpeg."""

import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
tempo = 164
beat = 60 / tempo
duration = 49.1
rng = np.random.default_rng(2841)
tau = 2 * np.pi
out = Path(__file__).resolve().parents[2] / "sounds/guardians/tiger-a.mp3"


def stereo():
    return np.zeros((round(rate * duration), 2), dtype=np.float32)


drums, rhythm, lead, orchestra, bass = (stereo() for _ in range(5))


def frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def env(t, attack, release):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def time(beats):
    return np.arange(round(rate * beat * beats)) / rate


def play(bus, start, y, gain=1, pan=0):
    i = max(0, round(start * rate * beat))
    n = min(len(y), len(bus) - i)
    if n > 0:
        bus[i:i+n] += (y[:n, None] * gain * np.sqrt([1 - pan, 1 + pan])).astype('f')


def filter_curve(signal, points, taps=193):
    # A short linear-phase EQ. Frequency and dB pairs also describe the
    # guitar speaker roll-off and the two distinct microphone positions.
    freq, db = np.transpose(points)
    gain = 10 ** (np.interp(np.fft.rfftfreq(taps, 1 / rate), freq, db) / 20)
    kernel = np.fft.fftshift(np.fft.irfft(gain, n=taps)) * np.hamming(taps)
    return np.convolve(signal, kernel.astype('f'), 'same')


def solo(at, length, note, level=1, pan=.07, bend=0, scoop=0):
    # One picked string, with a progressively wider vibrato, a short slide
    # up to the fret and an optional bend before the note is released.
    t = time(length + .049)
    wobble = np.sin(tau * 5.8 * t) * np.clip((t - .069) * 4.9, 0, 1) * .211
    pitch = note + wobble - scoop * np.exp(-t * 54)
    pitch += bend * np.clip((t - .066) * 5.4, 0, 1)
    phase = np.cumsum(frequency(pitch)) * (tau / rate)
    phase += .043 * np.sin(phase * 3.002) * np.exp(-9 * t)
    pick = rng.normal(size=len(t)) * .255 * np.exp(-155 * t)
    string = np.sin(phase) + .48 * np.sin(phase * 2 + .42) * np.exp(-2.3 * t)
    string += .29 * np.sin(phase * 3.001 - .3) + .19 * np.sin(phase * 4.002 + .89) * np.exp(-7.3 * t)
    string += .33 * np.sin(phase*5.004+.62) * np.exp(-6.32*t)
    string += .147 * np.sin(phase*7.009+1.59) * np.exp(-7.25*t)
    driven = np.tanh(3.88 * (string + pick) * np.exp(-.82 * t))
    driven += .29*np.tanh(2.5*np.sin(phase*1.004+.13))
    sound = (.82 * driven + .18 * string) * env(t, .0024, .021)
    play(lead, at, sound, .109 * level, pan)


def chord(at, length, note, level=1, mute=False):
    # Separate performances on either side. The palm mutes shorten the
    # sustain, suppress the fifth and leave the low string ringing briefly.
    for side in (-1, 1):
        t = time(length)
        hz = frequency(note + .041 * side + rng.uniform(-.012, .012))
        p = tau * hz * (t + .00041 * (1 - np.exp(-97*t)))
        fifth = p * (1.498 + .0016*side) - 1.44
        upper = p * (2 + side * .0027) - .61
        dry = np.sin(p) + .27 * np.sin(2*p+.27) + .164 * np.sin(3*p+.74)
        dry += (.59 if mute else .83) * np.sin(fifth) + .4 * np.sin(upper)
        dry += (.18*np.sin(3*fifth) + .12*rng.normal(size=len(p))) * np.exp(-125*t)
        amp = np.tanh(4.06 * dry * np.exp(-t * (13 if mute else 1.53)))
        amp *= np.exp(-t * (4.3 if mute else .38)) * env(t, .0017, .012)
        play(rhythm, at + (side + 1)*.007 + rng.random()*.007, amp, .139 * level, .90*side)


def low(at, length, note, level=1):
    t = time(length)
    p = tau * frequency(note) * (t + .00039 * (1 - np.exp(-74*t)))
    y = np.sin(p) + .44 * np.sin(2*p-.53) + .25 * np.sin(3*p) + .13 * np.sin(6*p+.35)*np.exp(-42*t)
    y = np.tanh(1.54*y) * np.exp(-1.52*t) * env(t,.0025,.015)
    play(bass, at, y, .195 * level)


def strings(at, length, note, level=1, pan=0, short=False):
    t = time(length + (.021 if short else .31))
    hz = frequency(note)
    signal = np.zeros(len(t))
    for side in (-1, 1):
        vibrato = .0016 * np.sin(tau*(4.79+side*.35)*t)
        phase = np.cumsum(hz*(1+vibrato+side*.00377))*(tau/rate) + rng.random()*tau
        for h in range(1, 8):
            signal += np.sin(h*phase+.11*h) / h**1.07
    bow = .49 * signal * env(t, .012 if short else .086, .034 if short else .123)
    if short:
        bow *= np.exp(-t*5.11)
    play(orchestra, at, bow, .048 * level, pan)


def keys(at, length, note, level=1, pan=-.35):
    t = time(length)
    angle = tau * frequency(note) * t
    s = sum(np.sin(angle*h*(1+.000061*h*h)) * np.exp(-t*(4.8+1.39*h)) / h**.88
            for h in range(1, 11))
    play(orchestra, at, s*env(t,.0019,.044), .084 * level, pan)


def hit(at, kind, velocity=1, pan=0):
    t = time({"kick": .78, "hat": .42, "crash": 4.9, "snare": 1.16, "ride": .98,
              "tom": 1.12, "swell": 4.05, "boom": 3.3}[kind])
    z = rng.normal(size=len(t))
    air = np.diff(z, prepend=0)
    if kind == "kick":
        y = np.sin(tau*(52*t + 2.1*(1-np.exp(-53*t)) + .16*(1-np.exp(-177*t))))
        y = .45 * y * np.exp(-t*16) + .122 * z * np.exp(-t*315)
    elif kind == "boom":
        y = .42*np.sin(tau*(36*t+4*(1-np.exp(-5.1*t)))) * np.exp(-t*3.6)
        y += filter_curve(z, [(0,-15),(180,0),(760,-25),(1500,-41)]) * .62 * np.exp(-t*4.1)
    elif kind == "snare":
        tone = np.sin(tau*(178*t+.692*(1-np.exp(-71*t)))) + .56*np.sin(tau*312*t)
        wires = filter_curve(z,[(0,-13),(850,-7),(1700,2),(3700,3),(6500,-1),(10000,-9),(17500,-20)])
        y = .167*tone*np.exp(-t*19)+.203*wires*np.exp(-t*14.8)
    elif kind == "tom":
        y = .31*np.sin(tau*((115-pan*72)*t+.58*(1-np.exp(-55*t))))*np.exp(-t*10.2)
        y += .055*z*np.exp(-94*t)
    else:
        rate_fall = {"hat": 52, "ride": 13, "crash": 3.45, "swell": 2.9}[kind]
        ringing = sum(np.sin(tau*f*t) for f in (2731, 4759, 6212, 7273, 8198)) * .071
        y = .084*(.47*air+.41*z+ringing) * np.exp(-t*rate_fall)
        if kind == "swell":
            y = y[::-1].copy()
    play(drums, at, y*env(t,.00081,.027), velocity, pan)


# Each row gives the bass, the low guitar course, and the inner voices.
changes = {
    'em': (28,40,55,59,64), 'c': (36,48,55,60,64), 'd': (26,38,54,57,62),
    'b': (35,47,54,57,63), 'am': (33,45,52,57,60), 'g': (31,43,55,59,62),
    'f': (29,41,53,57,60), 'dim': (27,39,54,57,60), 'e': (28,40,56,59,64),
    'cb': (35,47,55,59,64), 'fs': (30,42,54,57,60),
}
bars = [
    'em','em','c','b',                          # the climb
    'em','c','d','b','em','am','c','b',         # pursuit
    'g','d','am','b',                           # a brief opening
    'em','d','c','b','am','em','fs','b',        # solo
    'em','c','d','b','em',                     # return
]


def rush(b, label, bar):
    root, guitar, *voices = changes[label]
    bridge = 12 <= bar < 16
    soloing = 16 <= bar < 24
    accent = bar in (4,8,12,16,20,24,28)
    if accent:
        hit(b, 'crash', 1.26, -.47 if bar % 8 else .45)
    if bar in (4, 24):
        hit(b, 'boom', .73)
    for j, n in enumerate(voices):
        strings(b, 4, n + (12 if bridge else 0), .71 if soloing else .93, -.45+j*.44)
    if bridge:
        for step in (0,1.5,3):
            chord(b+step, 1.08 if step == 3 else 1.47, guitar, .95)
        for step in range(8):
            low(b+step/2,.5,root+(7 if step==5 else 0),.86)
        for j in range(16):
            keys(b+j*.25,1.02, [guitar, *voices, voices[1], voices[0], guitar, voices[0]][j%8]+12, .86, -.44)
    else:
        # Long-short-short, occasionally displaced or turned around.
        for beat_index in range(4):
            offset = b + beat_index
            reverse = beat_index == 3 and bar % 2 == 1
            gallop = [0,.25,.5] if reverse else [0,.5,.75]
            if bar == 28 and beat_index >= 2:
                gallop = [0] if beat_index==2 else [0,.5]
            for j, step in enumerate(gallop):
                length = (gallop+[1])[j+1]-step
                weight = 1.13 if j==0 else .88
                opening = j==0 and beat_index in (0,2)
                chord(offset+step, length*(.985 if opening else .849), guitar, weight, not opening)
                low(offset+step, length*.989, root+(12 if reverse and j==2 else 0), weight*.916)
            if not soloing:
                strings(offset+.5, .417, voices[beat_index%3]+12, .92, .45, True)
        for j in range(8):
            index = (2,1,0,1,2,1,0,1)[j]
            keys(b+j/2, .771, voices[index]+(12 if bar%4==1 else 0), .50 if soloing else .636)
    kicks = (0,6,11,14) if bridge else ((0,2,3,6,8,10,11,14) if bar%2==0 else (0,3,6,7,8,11,14,15))
    for step in kicks:
        hit(b+step/4,'kick',1 if step%4==0 else .79)
    for step in range(8):
        hit(b+step/2, 'ride' if 16<=bar<20 or bridge else 'hat', .64 if step%2 else 1.16,.46)
    for step in ((2,) if bridge else (1,3)):
        hit(b+step,'snare',1.1,-.1)
    if bar in (7,11,15,19,23,27):
        for j in range(3):
            hit(b+3.25+.25*j, 'tom' if bar in (11,19,27) else 'snare', .57+.15*j,-.4+j*.46)


# Beneath the surface. E pedal against an F natural, then diminished seventh
# figures run up into the entrance of the band on beat sixteen.
hit(0,'boom',.99)
hit(0,'crash',.61,.33)
for i in range(4):
    b = i*4
    root, guitar, *voices = changes[bars[i]]
    for j,n in enumerate(voices):
        strings(b,4,n,.65+i*.135,-.65+j*.63)
    for step in (0,1.5,3):
        low(b+step,.84,28 if i<3 else 35,.879)
        hit(b+step,'kick',.68)
    for j in range(16):
        cell = [[64,59,55,59,65,59,55,59], [67,59,66,59,64,59,63,59],
                [60,64,67,72,76,72,67,64], [63,66,69,72,75,78,81,84]][i]
        keys(b+.25*j,.93,cell[j%8]+(12 if i==3 and j>7 else 0),1.08, -.57+.14*(j%8))
    if i>=2:
        for j in range(8):
            strings(b+j*.5,.423,voices[j%3]+12,1.03,.43,True)
        chord(b,1.38,guitar,1)
        chord(b+1.5,1.31,guitar,.87)
hit(6,'boom',.82)
hit(11.95,'swell',1.52,-.31)
for j in range(12):
    hit(13+j*.25,'snare',.27+.064*j,.11)
for j,n in enumerate([71,72,75,78]):
    solo(15+j*.25,.237,n,.81,scoop=.35)

for bar in range(4,len(bars)):
    rush(bar*4,bars[bar],bar)

# Lengths are in sixteenths. A pickup into a rising fourth is answered by
# a descending turn around the raised seventh in the dominant bars.
theme = [
    [(83,2),(88,3),(90,1),(91,4),(90,2),(88,2),(83,2)],
    [(84,3),(83,1),(79,2),(76,2),(79,2),(83,2),(84,4)],
    [(81,2),(86,3),(88,1),(90,4),(88,2),(86,2),(81,2)],
    [(83,4),(81,2),(78,2),(75,2),(78,1),(81,1),(83,2),(87,2)],
    [(88,4),(83,2),(79,2),(83,2),(88,1),(90,1),(91,3),(88,1)],
    [(93,4),(91,1),(90,1),(88,2),(84,2),(88,2),(86,2),(84,2)],
    [(83,2),(84,1),(86,1),(88,2),(84,2),(79,3),(81,1),(83,2),(79,2)],
    [(78,2),(81,2),(83,2),(87,2),(90,3),(87,1),(83,2),(81,2)],
]


def phrase(at, row, shift=0, harmony=0):
    assert sum(length for _,length in row) == 16
    elapsed=0
    for n, units in row:
        start=at+elapsed/4
        note=n+shift
        solo(start,units*.25-.019,note,1.04 if units>=3 else .953,scoop=1.28 if elapsed==0 else .12)
        if harmony:
            scale = (0,2,3,4,6,7,9,11) if int(at/4) in (7,11,15,27) else (0,2,4,6,7,9,11)
            lower = next((note-d for d in (4,3,5) if (note-d)%12 in scale),note-4)
            solo(start+.021,units*.25-.027,lower,harmony,pan=-.47)
        elapsed+=units


for i,row in enumerate(theme):
    phrase(16+i*4,row,-12,.48 if i in (3,5,7) else 0)

# The galop drops to half time. Bowed octaves answer a high, bent guitar.
bridge = [
    [(79,6),(81,2),(83,4),(86,2),(88,2)],
    [(90,6),(88,2),(86,3),(81,1),(78,4)],
    [(84,4),(83,2),(81,2),(88,4),(86,2),(84,2)],
    [(83,6),(81,1),(78,1),(75,2),(78,2),(81,2),(83,2)],
]
for i,row in enumerate(bridge):
    phrase(48+i*4,row,0,.32 if i==2 else 0)
    for j,n in enumerate(([71,74,76,74],[69,74,78,74],[72,76,79,76],[75,78,81,87])[i]):
        strings(48+i*4+j,1.05,n,.98,.41)

# Solo. Alternate fretted notes against the open B and E, cross strings
# in sextuplets, then climb a sequence of diminished seventh arpeggios.
def run(at, beats, notes, octave=False):
    step=beats/len(notes)
    for i,n in enumerate(notes):
        solo(at+i*step,step-.011,n,.98 if i%4==0 else .88,scoop=.23 if i%3==0 else 0)
        if octave:
            keys(at+i*step,.493,n-12,.66,.4)


run(64,4,[64,71,67,71,76,71,79,71,83,71,81,71,79,71,76,71])
run(68,3,[74,78,81,86,90,86,81,78,74,78,81,86,90,86,81,78,74,78],True)
solo(71,.962,81,bend=2)
run(72,2,[84,83,79,83,81,79,76,72])
solo(74,1.452,77,bend=2,scoop=.72)
run(75.5,.5,[76,72])
run(76,4,[75,78,81,84,87,84,81,78,75,72,69,66,63,66,69,72],True)
run(80,4,[69,72,76,81,84,81, 76,72,69,72,76,81, 84,88,84,81,76,72, 69,64,69,72,76,81])
run(84,2,[83,79,76,71,67,64,67,71])
solo(86,1.97,74,bend=2,scoop=.375)
run(88,4,[66,69,72,76,78,76,72,69,72,76,78,81,84,81,78,76],True)
run(92,3,[75,78,81,84,78,81,84,87,81,84,87,90],True)
solo(95,.965,87,scoop=2)

# The first phrase returns with a harmony guitar and a high string descant.
for i,row in enumerate(theme[:4]):
    phrase(96+i*4,row,-12,.60)
    for j,n in enumerate(([83,79],[76,79],[81,78],[75,78])[i]):
        strings(96+i*4+j*2,2,n,1.05,.55)
        strings(96+i*4+j*2,2,n+12,.39,-.55)
solo(112,1.93,86,1.04,bend=2)
solo(112.026,1.87,83,.58,-.43)
run(114,2,[88,86,83,79,76,71,67,64],True)

# The last ten beats broaden across the sinking animation. Three stabs
# against a falling bass, a final ascent, then E major ringing in the water.
for k,label in enumerate(['c','am','f','b','b']):
    at=116+k*2
    root,guitar,*voices=changes[label]
    chord(at,1.78,guitar,1.17)
    low(at,1.92,root,1.2)
    hit(at,'kick')
    hit(at,'tom',1,.21*k-.52)
    if k in (0,3):
        hit(at,'crash',1,-.4)
    else:
        hit(at+1,'snare',.85)
    for j,n in enumerate(voices):
        strings(at,2,n,1.14,.41-j*.41)
    for j in range(8):
        keys(at+j*.25,1.35,voices[(7-j)%3]+(12 if j<5 else 0),.87)
    if k<3:
        solo(at,1.92,[84,81,77][k],1.01,scoop=.74)
        solo(at+.02,1.9,[76,72,69][k],.53,pan=-.42)
run(122,2,[75,78,81,83,87,83,81,78])
solo(124,1.64,75,1.09,scoop=1.2)
for j in range(7):
    hit(124+.25*j,'snare',.29+j*.086)
hit(126,'boom')
hit(126,'kick')
hit(126,'crash',1.45,.32)
chord(126,6.88,40,1.23)
low(126,6.7,28,1.22)
solo(126,5.7,76,1,scoop=.64)
solo(126.018,5.5,71,.52,pan=-.4)
for i,n in enumerate((40,47,52,56,59,64,68,71,76)):
    keys(126+i*.048,6.26,n,1.22,.14*i-.53)
    strings(126,5.34,n,.621,-.64+i*.154)
for j,n in enumerate((76,83,88,92)):
    keys(127.5+j*.5,3.8,n,.74,-.45+j*.3)

# Guitar cabinets and low end. Keep a clear octave between the bass and
# guitar, and roll off pick harmonics beyond the response of the speaker.
for ch in range(2):
    rhythm[:,ch] = filter_curve(rhythm[:,ch],[
        (0,-23),(85,-7),(182,1),(325,0),(641,-4),(1121,-1),(1600+ch*207,2),
        (2185,-1),(3020+ch*187,2),(3988,-5),(5532,-19),(8000,-42)
    ],769)
    lead[:,ch] = filter_curve(lead[:,ch],[
        (0,-33),(130,-10),(310,-1),(530,-1),(880,.25),(1340,1),
        (2100,1),(2700,-1),(3400,-4),(4450,-10),(6200,-33),(9000,-48)
    ],385)
    bass[:,ch] = filter_curve(bass[:,ch], [
        (0,-25),(39,1.2),(95,1),(214,-4),(800,-7),(2600,-16),(4900,-29)
    ],1537)

# Dotted eighth echoes alternate between the walls. Give the drum kit a
# tighter room than the strings and guitar so the gallop stays distinct.
rooms = stereo()
for delay,level in ((.75,.203),(1.5,.109),(2.25,.058),(3,.036)):
    n=round(rate*beat*delay)
    rooms[n:]+=lead[:-n,::-1]*level
hall = lead + .54*orchestra + .41*drums + .27*rhythm
for i,(delay,level) in enumerate(((.025,.113),(.042,.096),(.062,.089),(.098,.071),(.133,.057),(.174,.048))):
    n=round(delay*rate)
    rooms[n:]+=hall[:-n,::-1 if i%2 else 1]*level
for delay in (.0671,.0817,.1043,.1297):
    n=round(delay*rate)
    rooms[n:]+=rooms[:-n,::-1]*.343

mix = drums + bass + rhythm + lead + orchestra + rooms
# Remove offset introduced by asymmetric guitar clipping.
for ch in range(2):
    mix[:,ch] = filter_curve(mix[:,ch],[(0,-65),(17,-9),(35,0),(20000,0)],3073)
mix = .761 * np.tanh(.973 * mix)
mix[-round(rate*1.36):] *= np.linspace(1,0,round(rate*1.36))[:,None] ** 1.54
print("Peak %.1f dBFS" % (20*np.log10(np.max(np.abs(mix)))))
for track,bus in [('drums',drums),('low',bass),('guitars',rhythm),('lead',lead),('strings/keys',orchestra),('master',mix)]:
    print(track, 'RMS dBFS', round(20*np.log10(np.sqrt(np.mean(bus**2))), 1))
subprocess.run([
    "ffmpeg","-nostdin","-loglevel","error","-y","-f","f32le","-ar",str(rate),"-ac","2",
    "-i","pipe:0","-threads","1","-c:a","libmp3lame","-b:a","192k",
    "-metadata","title=Hoarfrost Pursuit","-metadata","album=Baan Kaew",str(out)
], input=mix.astype("<f4").tobytes(), check=True)
