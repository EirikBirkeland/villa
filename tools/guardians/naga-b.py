"""Tide of the Black Moon. A concert waltz in F sharp minor for the pool."""
import os
from pathlib import Path
import subprocess
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
bpm = 156                         # The dotted quarter, in 9/8
eighth = 60 / (3 * bpm)
length = round(49.1 * rate)
rng = np.random.default_rng(95041)
tau = np.pi * 2
drums, bass, rhythm, bow, keys, solo = [np.zeros((length, 2), np.float32) for _ in range(6)]


def add(bus, beat, signal, gain, pan=0):
    start = round(beat * eighth * rate)
    y = signal[:length-start] * gain
    bus[start:start+len(y)] += y[:, None] * np.sqrt([1-pan, 1+pan])


def seconds(duration):
    return np.arange(round(duration * rate), dtype=np.float32) / rate


def envelope(t, attack, release):
    return np.minimum(t/attack, 1) * np.minimum((t[-1]-t)/release, 1)


def shape(bus, points):
    # Broad equalisation after summing voices. The speaker rolloff keeps
    # the upper partials of the two distorted parts out of the cymbals.
    n = 1 << (len(bus)-1).bit_length()
    gain = np.interp(np.fft.rfftfreq(n, 1/rate), *zip(*points)).astype(np.float32)
    for side in (0, 1):
        bus[:, side] = np.fft.irfft(np.fft.rfft(bus[:, side], n) * gain, n)[:len(bus)]


def voice(kind, at, pitch, span, gain, pan=0, bend=0):
    release = {"pluck": .33, "bell": 1.8, "strings": .105, "violin": .047,
               "lead": .034, "chord": .028, "bass": .014}[kind]
    t = seconds(span * eighth + release)
    hz = 440 * 2**((pitch-69)/12)
    phase = tau * hz * t
    attack = .002
    if kind in ("lead", "violin"):
        depth = np.minimum(t/.17, 1) * .009
        vibrato = np.sin(tau * rng.uniform(5.15, 6.21) * t)
        slide = (2**(bend/12)-1) * np.exp(-t/.024)
        phase = tau * hz/rate * np.cumsum(1.0 + depth*vibrato + slide, dtype=np.float64)
    if kind == "lead":
        # A picked string, bending from the previous fret into each accent.
        pluck = np.sin(phase) + .44*np.sin(2*phase+.41) + .27*np.sin(3*phase-.6)
        pick = .37*np.sin(6*phase+.744)*np.exp(-24*t) + rng.normal(0,.24,len(t))*np.exp(-234*t)
        tone = np.tanh((2.1+.13*np.cos(tau*6*t)) * pluck + pick)
        tone += .24*np.sin(phase*1.002) + .09*np.sin(2*phase-.14)
        tone *= .79 + .21*np.exp(-14*t)
        tone *= .855
        out = solo
    elif kind in ("strings", "violin"):
        attack = .083 if kind == "strings" else .014
        tone = np.zeros_like(t)
        for detune in (-.0047, .0003, .0053):
            a = phase * (1+detune+rng.uniform(-.001,.001)) + rng.uniform(0,tau)
            a += .008*hz/6*np.sin(tau*rng.uniform(4.7,6.1)*t)
            for i in range(1, min(13, int(11500/hz)+1)):
                tone += np.sin(a*i) * (1.+.21*np.sin(i*1.9)) / i**.94
        tone *= .55 * (1+.08*np.cos(15*t))
        if kind == "violin":
            tone *= .897
        out = bow
    elif kind == "bass":
        a = phase + .095*(1-np.exp(-50*t))
        tone = .58*np.sin(a)+.53*np.tanh(2*np.sin(a)+.65*np.sin(2*a)+.44*np.sin(3*a))
        tone += .21*np.exp(-17*t)*np.sin(5*a)
        out = bass
    elif kind == "chord":
        a = phase * (1+.004*pan) + .17*(1-np.exp(-58*t))
        root = np.sin(a)+.36*np.sin(2*a+.3)+.32*np.sin(3*a)
        fifth = np.sin(a*1.4983)+.28*np.sin(a*2.9966+.2)
        transient = rng.normal(0, .21, len(t))*np.exp(-165*t)
        tone = np.tanh(2.1*root + 1.53*fifth + transient)*(.36+.71*np.exp(-8*t))
        out = rhythm
    elif kind == "pluck":
        tone = sum(np.sin(phase*i*(1+i*.00024))*np.exp(-t*(7+3*i))/i**.65 for i in range(1, 8))
        out = keys
    else:
        tone = sum(np.sin(phase*ratio)*amp*np.exp(-t*decay) for ratio, amp, decay in (
            (1,1,2.8),(2.003,.49,2),(2.742,.22,4.9),(4.105,.32,8.4),(6.81,.18,17)))
        out = keys
    add(out, at, tone*envelope(t, attack, release), gain, pan)


def hit(at, kind, gain, pan=0):
    t = seconds({"kick":.38, "snare":.31, "tom":.48, "ride":.46,
                 "hat":.108, "crash":1.81, "swell":1.146}[kind])
    noise = rng.standard_normal(len(t))
    if kind == "kick":
        phase = tau*(49*t+2.48*(1-np.exp(-45*t)))
        y = (np.sin(phase)+.21*np.sin(2*phase))*np.exp(-13*t)
        y += (.28*noise+.44*np.sin(t*13186))*np.exp(-277*t)
    elif kind == "snare":
        phase = tau*(181*t+.83*(1-np.exp(-61*t)))
        y = (.76*np.sin(phase)+.32*np.sin(phase*1.514))*np.exp(-21*t)
        y += (.53*noise + .24*np.roll(noise, 1))*np.exp(-15*t)
        y += .28*np.diff(noise, prepend=0)*np.exp(-96*t)
    elif kind == "tom":
        phase = tau*((116-pan*78)*t+.61*(1-np.exp(-36*t)))
        y = (.84*np.sin(phase)+.34*np.sin(phase*1.63))*np.exp(-8*t)+noise*.21*np.exp(-79*t)
    else:
        metal = np.diff(noise, prepend=0)*.29
        for partial in [2612, 3736, 4941, 8190, 10532]:
            metal += .105*np.sin(tau*t*partial*rng.uniform(.98,1.02))
        decay = {"ride":8.3,"hat":49,"crash":2.87,"swell":2.71}[kind]
        y = metal*np.exp(-decay*t)
        if kind == "swell":
            y = y[::-1]
    add(drums, at, y*envelope(t,.0009,.016), gain, pan)


# Each voicing gives the electric bass and the five harp/keyboard strings.
chords = {
    "F#m": (30,49,54,57,61,66), "D":  (38,45,50,54,57,62),
    "Bm": (35,47,50,54,59,62), "C#7": (37,47,53,56,61,65),
    "A":  (33,45,49,52,57,61), "E":  (28,47,52,56,59,64),
    "G#dim": (32,47,50,56,59,62), "G#7": (32,48,51,56,60,63),
    "C#m": (37,44,49,52,56,61), "F#7": (30,46,49,52,58,61),
    "A7": (33,45,49,52,55,61), "C#":  (37,44,49,53,56,61),
}
theme = "F#m D Bm C#7 F#m A7 D C#7"
progression = ("F#m D Bm G#dim C# " + theme + " A E F#m C#m D A Bm C#7 "
               "F#m F#7 Bm E A G#7 C#m C#7 " + theme + " Bm G#dim C#").split()
assert len(progression) == 40

for bar, chord in enumerate(progression):
    b = bar*9
    root, *notes = chords[chord]
    intro, final = bar < 5, bar >= 37
    for i, pitch in enumerate(notes[1:4]):
        voice("strings", b+.027*i, pitch, 8.78, .031 if intro or final else .029, (.42,-.52,.27)[i])
    # The broken chords accelerate in the first rise, dropping to half
    # speed once the two soloists begin to trade their phrases.
    for i, z in enumerate([0,1,2,3,4,3,2,1,2,3,4,3,2,1,0,1,2,3]):
        if not intro and i%2 and bar < 29:
            continue
        voice("pluck", b+.5*i, notes[z]+(24 if intro else 12), .69,
              (.071 if intro else .035)*(1 if i%3==0 else .75), -.48)
    if bar in (0,2,5,9,13,17,21,25,29,33,37):
        hit(b, "crash", .18, .39 if bar%4==1 else -.38)
        voice("bell", b, notes[3]+24, 3, .088, .47)
    if intro:
        voice("bass", b, root, 8.64, .116)
        for i in ([0,6] if bar < 2 else [0,2,3,5,6,7,8]):
            hit(b+i,"kick",.365 if i%3==0 else .243)
        if bar in (3,4):
            for i in range(6 if bar==3 else 0, 18):
                hit(b+i*.5, "snare", (.074+.007*i)*(1 if i%2==0 else .72), -.12)
        if bar == 4:
            hit(b, "swell", .209)
        continue
    if final:
        accents = [0,3,6] if bar == 37 else ([0,2,4,6,8] if bar == 38 else [0,3,5,6,7,8])
    elif 21 <= bar < 29:
        accents = [0,1,2,3,4,5,6,7,8]
    else:
        accents = [0,1,2,3,5,6,7,8]
    for z in accents:
        pitch = root + (12 if z in (2,7) else 7 if z == 5 and chord != "G#dim" else 0)
        voice("bass", b+z, pitch, .96 if z%3==0 else .83, .169 if z%3==0 else .124)
        for side in (-.84,.84):
            if z in (1,7) and bar<29:
                continue
            voice("chord", b+z+.037*(side+1), root+12, 1.26 if z==3 else .76,
                  .112 if z%3==0 else .084, side)
    kicks = [0,2,5,6,7.5] if bar%2 else [0,1.5,2,4,5,6,8]
    for z in accents if final else kicks:
        hit(b+z,"kick", .468 if z in (0,6) else .34)
    for z in ([3,6,8] if bar%2 else [3,7]):
        hit(b+z+.038,"snare", .315 if z!=8 else .188, -.115)
    for z in range(9):
        if z%3 == 0:
            hit(b+z,"ride",.089,.39)
        else:
            hit(b+z,"hat",.084 if z%3==2 else .062,.49)
    if bar in [8,12,16,20,24,28,32,36,39]:
        for i in range(6):
            hit(b+6+i*.5, "snare" if i<2 else "tom", .186+i*.021, -.64+i*.223)


def line(bar, instrument, phrase, gain=.17, pan=.12):
    # Bare pitches last an eighth. A tuple holds a note over a beat,
    # or approaches it from a grace note by a small slide.
    pos = 0
    for note in phrase:
        pitch, duration, *bends = (note,1) if isinstance(note,int) else note
        if pitch:
            voice(instrument, 9*bar+pos, pitch, duration*.969,
                  gain*(1 if pos%3==0 else .912), pan, bends[0] if bends else 0)
        pos += duration
    assert pos==9, (bar, pos)


# The call rises a minor third, then whips down through the leading tone.
call = [
    [(78,2,-2),81,(85,2),83,81,80,78],
    [(81,3,-1),78,76,74,73,74,76],
    [(78,2),74,(71,2),73,74,78,83],
    [(80,3,1),77,78,80,81,80,77],
    [(78,2,-1),81,(85,2),86,85,83,81],
    [(79,2),76,73,76,79,81,83,85],
    [(86,3,-2),85,81,78,76,74,73],
    [(71,2),73,77,80,83,85,83,80]
]
answer = [
    [(81,3,-1),76,78,80,(81,2),85],
    [(83,2),81,(80,3),76,78,80],
    [(81,2),85,90,88,85,81,80,78],
    [(80,3,1),76,73,75,76,80,83],
    [(86,3,-1),81,85,86,90,88,86],
    [(85,2),83,81,80,78,76,73,76],
    [(74,2),78,83,81,78,74,73,71],
    [(73,2),77,(80,2),83,86,85,83]
]
for i in range(8):
    line(5+i,"lead",call[i],.165,.105)
    line(13+i,"violin",answer[i],.125,-.31)
    # Mid-register answers below the long notes of the first violin.
    n = chords[progression[13+i]]
    line(13+i,"lead",[(0,3),(n[2]+12,2,-2),n[3]+12,(n[4]+12,3)],.112,.37)

line(2,"violin",[(66,3),71,73,74,(78,3)],.082,-.27)
line(3,"violin",[(80,2),78,77,74,71,68,71,74],.086,-.27)
line(4,"lead",[(73,3,-2),68,73,77,80,77,73],.128,.13)

# The violin answers each sweep of the guitar in contrary motion.
cadenzas = [
    [78,73,69,66,69,73,78,80,81,85,81,80,78,76,74,73,71,69],
    [70,73,76,78,82,85,88,85,82,78,76,73,70,73,76,78,82,85],
    [83,78,74,71,74,78,83,85,86,90,86,85,83,81,80,78,76,74],
    [76,80,83,88,86,83,80,76,71,68,71,76,80,83,86,88,86,83],
    [85,81,76,73,76,81,85,88,85,81,80,78,76,73,71,69,71,73],
    [75,80,84,87,84,80,78,75,72,68,72,75,78,80,84,87,90,87],
    [88,87,85,83,80,76,73,76,80,83,80,76,73,71,68,64,68,71],
    [73,77,80,83,86,89,92,89,86,83,80,77,73,77,80,83,80,77]
]
for i, run in enumerate(cadenzas):
    player = "lead" if i%2==0 else "violin"
    line(21+i,player,[(n,.5) for n in run], .138 if i%2==0 else .121, .21 if i%2==0 else -.25)
    n = chords[progression[21+i]]
    line(21+i,"violin" if i%2==0 else "lead",
         [(n[4]+12,3),(n[3]+12,3),(n[2]+12,3)],.065 if i%2==0 else .077,-.35 if i%2==0 else .41)

# Return with both soloists a sixth apart. Break the last cadence with
# a diminished descent and ring out the tonic as the horns disappear.
for i, phrase in enumerate(call):
    line(29+i,"lead",phrase,.162,.13)
    scale = {1,2,5,6,8,9,11} if i in (3,7) else {1,2,4,6,8,9,11}
    if i == 5:
        scale = {1,2,4,6,7,9,11}
    harmony = []
    for item in phrase:
        note, duration = (item,1) if isinstance(item,int) else item[:2]
        sixth = [k for k in range(note-11,note) if k%12 in scale][1]
        harmony.append((sixth,duration))
    line(29+i,"violin",harmony,.093,-.32)
line(37,"violin",[(86,3,-1),83,81,78,74,73,71],.129,-.21)
line(38,"lead",[80,77,74,71,68,65,62,59,56],.161,.18)
line(39,"lead",[(61,3),65,68,73,77,80,85],.152,.08)
for pitch in (30,42,49,54,57,61,66,68):
    voice("strings",360,pitch,11,.057,rng.uniform(-.54,.54))
for pitch in (54,61,69,78,85,90):
    voice("bell",360+(pitch-54)*.016,pitch,4,.082,rng.uniform(-.53,.53))
voice("lead",360,90,6.1,.11,.16,-1)
voice("bass",360,30,6.1,.162)
hit(360,"kick",.5)
hit(360,"crash",.169,-.43)
hit(360.1,"crash",.12,.54)

shape(rhythm, [(0,0),(90,.24),(180,.91),(620,.68),(1780,1),(3510,.68),(5200,.1),(6800,0)])
shape(solo, [(0,0),(130,.4),(270,1),(1700,1.1),(2700,.81),(4100,.43),(5800,.09),(7300,0)])
shape(bow, [(0,0),(125,.58),(480,1.02),(870,.86),(2600,1),(5100,.58),(8900,.17),(12200,0)])
shape(drums, [(0,0),(42,1.06),(105,.94),(1200,.88),(4900,1),(10800,.78),(16100,.19),(19900,0)])
for delay, gain in ((1.5,.167),(3,.115),(4.5,.069)):
    d = round(delay*rate*eighth)
    solo[d:] += solo[:-d,::-1]*gain

# Diffuse reflections behind the players. Each channel has a different
# impulse response and the high frequencies die away first.
send = bow + solo + .62*keys + .23*drums + .13*rhythm
mix = drums + bass + keys + rhythm + bow + solo
t = seconds(1.65)
for side in (0,1):
    response = rng.standard_normal(len(t))*np.exp(-t*4.3)
    response[t<.028] = 0
    response = np.convolve(response, np.ones(7), "same")
    response /= np.linalg.norm(response)
    n = 1 << (length+len(response)-1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(send[:,1-side], n)*np.fft.rfft(response,n), n)
    mix[:,side] += .148*wet[:length]
shape(mix, [(0,0),(22,.26),(43,1),(290,1),(1800,.91),(7900,.96),(16500,.72),(21500,.04)])
mix = .762*np.tanh(1.065*mix)
mix[-rate:] *= np.linspace(1,0,rate)[:,None]
target = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "naga-b.mp3"
subprocess.run(["ffmpeg","-loglevel","error","-y","-f","f32le","-ar",str(rate),"-ac","2",
                "-i","pipe:0","-threads","1","-b:a","192k","-metadata","title=Tide of the Black Moon",
                str(target)],input=mix.astype("<f4").tobytes(),check=True)
