"""Rhapsody in Ink. Run with Python, NumPy and ffmpeg to render the pool encounter."""
import os
import subprocess
from pathlib import Path
from functools import lru_cache

os.environ["OPENBLAS_NUM_THREADS"] = os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

RATE, BPM = 44100, 163
LENGTH = round(49.1 * RATE)
BEAT = 60 / BPM
TAU = np.pi * 2
rng = np.random.default_rng(16342)
drums, cymbals, bass, rhythm, organ, guitar, strings = [
    np.zeros((LENGTH, 2), np.float32) for _ in range(7)
]


# The fiddle performance includes its room sound and echoes. The score below
# keeps the written line for future takes. Only the final mix goes in the game.
# Solo violin samples from VSCO 2 Community Edition (CC0).
fiddle_path = Path(__file__).with_name("kraken-b-fiddle.flac")
fiddle = np.frombuffer(subprocess.check_output([
    "ffmpeg", "-v", "error", "-i", str(fiddle_path), "-ar", str(RATE),
    "-ac", "2", "-f", "f32le", "pipe:1",
]), dtype="<f4").reshape(LENGTH, 2)


def seconds(length):
    return np.arange(round(length * RATE)) / RATE


def ease(x):
    return np.clip(x, 0, 1)


def pitch(n):
    return 440 * 2 ** ((n - 69) / 12)


def add(track, when, sound, level, pan=0):
    start = round(when * BEAT * RATE)
    end = min(LENGTH, start + len(sound))
    if end > start:
        track[start:end] += (sound[:end-start, None] * level * np.sqrt([1-pan, 1+pan]))


def filter_sound(sound, points):
    # Linear gain between breakpoints, with silence before and after the note.
    n = 1 << (len(sound) + RATE // 12).bit_length()
    f = np.fft.rfftfreq(n, 1 / RATE)
    gain = np.interp(f, *zip(*points))
    return np.fft.irfft(np.fft.rfft(sound, n) * gain, n)[:len(sound)]


def noise(t, points):
    a = filter_sound(rng.normal(size=len(t)), points)
    return a / a.std()


@lru_cache(None)
def drum(name, take):
    # Snap and body are independent. Four slightly different takes keep
    # the pitch and the stick noise moving during a roll.
    tuning = (1.0, .993, 1.015, .98)[take]
    if name == "kick":
        t = seconds(.38)
        p = TAU * (53*t + 1.39*(1-np.exp(-55*t)) + .53*(1-np.exp(-212*t)))
        thump = np.sin(p*tuning) * np.exp(-15*t)
        click = noise(t, [(0,0),(1700,0),(3500,1),(6000,.2),(8400,0)])
        y = 1.02*thump + .32*np.sin(2*p)*np.exp(-41*t) + .23*click*np.exp(-175*t)
    elif name == "snare":
        t = seconds(.5)
        skin = np.sin(TAU*tuning*(187*t + .65*(1-np.exp(-110*t))))
        skin += .35*np.sin(TAU*tuning*338*t)
        rattle = noise(t, [(0,0),(600,0),(1250,.64),(2600,1),(6100,.66),(11700,0)])
        y = .82*skin*np.exp(-18*t) + rattle*(.36*np.exp(-13*t)+.24*np.exp(-140*t))
    elif name.startswith("tom"):
        t = seconds(.67)
        h = (95, 117, 158, 201)[int(name[-1])]
        p = TAU*tuning*(h*t+.83*(1-np.exp(-41*t)))
        y = (.83*np.sin(p)+.23*np.sin(1.68*p))*np.exp(-9*t)
        y += .14*rng.normal(size=len(t))*np.exp(-54*t)
    else:
        decay = dict(hat=43, open=13, ride=6.8, crash=2.37, splash=3.6)[name]
        t = seconds(6/decay)
        metal = noise(t, [(0,0),(1150,0),(3400,.31),(5200,.74),(6800,.45),
                          (8700,1),(10100,.87),(14400,.44),(17200,0)])
        partials = sum(np.cos(TAU*hz*t*tuning) for hz in (3421,3957,5363,6388,7941,10944))
        y = (metal + (.25 if name == "ride" else .067)*partials) * np.exp(-t*decay)
        y *= .65+.35*ease(90*t)
    return y * ease(t*1800) * ease((t[-1]-t)*75)


def hit(name, at, level=1, pan=0):
    kit = name in {"kick","snare"} or name.startswith("tom")
    y = drum(name, int(rng.integers(4)))
    add(drums if kit else cymbals, at, y, level, pan)


def note(track, at, n, beats, level, pan=0, bend=0):
    length = beats*BEAT
    release = .042
    if track is organ:
        release = .164
    elif track is strings:
        release = .32
    t = seconds(length+release)
    if track is fiddle:
        # The solo is already recorded. Advance past the old pick noise
        # so the seeded backing instruments and reverbs stay identical.
        rng.normal(size=len(t))
        return
    hz = pitch(n)
    attack = .0025
    if track is guitar:
        # Bend up to the destination note, then bring the vibrato in.
        q = hz * (t + (2**(bend/12)-1)*.040*(1-np.exp(-t/.040)))
        q += hz*.00031*ease((t-.032)/.114)*np.sin(TAU*(5.42+.29*t)*t)
        p = TAU*q
        bridge = np.sin(p) + .52*np.sin(2*p+.42) + .41*np.sin(3*p+.25)
        bridge += .18*np.sin(4*p-.31)+.14*np.sin(6*p+.2)
        transient = rng.normal(size=len(t)) * .23*np.exp(-132*t)
        y = np.tanh(bridge*(1.98+1.25*np.exp(-50*t))+transient)
        y -= .29*np.tanh(1.51*np.sin(p-.91))
        y *= .82 + .18*np.exp(-4.5*t)
    elif track is organ:
        # Two manuals, with a harpsichord attack over sustained drawbars.
        p = TAU*hz*t
        wheel = sum(strength*np.sin(p*h*(1+pan*.002)+.14*np.sin(TAU*4.71*t))
                    for h, strength in [(1,.62),(2,.36),(3,.28),(4,.09),(6,.074)])
        jack = sum(np.sin(h*p*(1+.00015*h))*np.exp(-(4.8+1.18*h)*t)/h**.64
                   for h in range(1,min(13, int(15200/hz))))
        y = .53*wheel + .60*jack + .127*np.sin(2.004*p+.58*np.sin(p))*np.exp(-7.5*t)
        y *= .89+.11*np.cos(24*t)
    elif track is strings:
        attack = min(length*.28, .108)
        y = np.zeros_like(t)
        for detune in (.995, 1.003, 1.007):
            p = TAU*hz*detune*t + .163*np.sin(TAU*5.17*t+rng.random()*TAU)
            p += rng.random()*TAU
            for h in range(1, 10):
                y += .41*np.sin(h*p)/h**.89
        y *= .91+.09*np.sin(12*t+4*pan)
    elif track is rhythm:
        # Each side has a separate take of the root and fifth.
        p = TAU*hz*(1+.0046*pan)*(t+.00027*(1-np.exp(-t*88)))
        fifth = 1.498*p
        muted = beats < .45
        wire = np.sin(p)+.38*np.sin(2*p)+.23*np.sin(3*p+.29)
        wire += .62*np.sin(fifth)+.27*np.sin(2*fifth-.12)+.21*np.sin(3*fifth)
        wire += rng.normal(size=len(t))*.19*np.exp(-113*t)
        drive = (2.9 if muted else 2.28)*np.exp(-t*(6.7 if muted else .93))
        y = np.tanh(wire*drive) * np.exp(-t*(5.1 if muted else .69))
    else:
        p = TAU*hz*(t+.00038*(1-np.exp(-t*55)))
        y = .72*np.sin(p)+.44*np.sin(2*p-.23)+.28*np.sin(3*p)+.16*np.sin(4*p)
        y += .15*np.sin(6*p)*np.exp(-11*t)+.16*np.sin(9*p)*np.exp(-20*t)
        y = .42*np.sin(p)+.72*np.tanh(y*1.87)
        y *= .76 + .24*np.exp(-8*t)
    y *= ease(t/attack) * ease((t[-1]-t)/release)**1.66
    add(track, at, y, level, pan)


def chord(at, n, size, volume):
    for side in (-.84, .84):
        note(rhythm, at+(.014 if side>0 else 0), n, size, volume, side)


# Bass pitch, power chord and four close upper voices.
harmony = {
    "Em": (28,40,55,59,64,66),
    "D": (38,38,54,57,62,66),
    "C": (36,36,52,55,60,64),
    "B": (35,35,51,54,59,63),
    "B7": (35,35,51,57,59,66),
    "Am": (33,45,52,57,60,64),
    "G": (31,43,55,59,62,67),
    "G/B": (35,43,55,59,62,67),
    "F#7": (30,42,52,58,61,66),
    "Bm": (35,47,54,59,62,66),
    "F": (29,41,53,57,60,65),
    "F#dim": (30,42,54,57,60,63),
    "Em/B": (35,40,52,55,59,64),
}
bars = [
    "Em","C","Am","B7",
    "Em","D","C","B7","Em","G/B","Am","B",
    "C","F#dim","B7","Em","Am","F#7","Bm","B7",
    "C","D","F","B7","Em","D","C","B7","Em",
    "Am","Em/B","B7",
]


def roll(at, tones, speed=.25, amount=.09, pan=-.34, instrument=organ):
    for j, n in enumerate(tones):
        if n:
            note(instrument, at+j*speed, n, .89*speed,
                 amount*(1 if j%4==0 else .88), pan+.14*np.sin(j*.88))


def melody(at, voice, events, amount, pan):
    # Positions and durations in sixteenths. Optional fourth field is
    # the pitch at the start of the slide, relative to the written note.
    for start,n,duration,*slide in events:
        note(voice, at+start/4, n, duration*.242, amount, pan, slide[0] if slide else 0)


def fill(at, count=8):
    for j,name in enumerate(("snare","snare","tom3","tom2","snare","tom1","tom0","tom0")):
        if j >= count:
            break
        hit(name, at+j*.25, (.265 if j%2 else .342), -.38+j*.12)


def drums_and_bass(i, b, low, root):
    if i < 4:
        for j in ([0,6,10] if i!=3 else [0,3,6,8,10,12]):
            hit("kick", b+j/4, .48 if j==0 else .36)
            note(bass,b+j/4,low,.63,.19)
            chord(b+j/4,root,.44,.113)
        if i==3:
            fill(b+2, 6)
        else:
            for j,h in [(3,1),(3.5,0)]:
                hit("tom"+str(h),b+j,.24,.19*h)
        return
    if i>=29:
        pattern = [0,3,6,8,12] if i<31 else [0,2,4,5,6,7]
        for j in pattern:
            hit("kick",b+j/4,.48)
            chord(b+j/4,root,.41 if j!=8 else .87,.121)
            note(bass,b+j/4,low,.44,.226)
            hit("tom"+str(int((15-j)%4)),b+j/4,.231,.24-.04*j)
        if i==31:
            for j in range(0,8):
                hit("snare", b+j/4, .193+.021*j)
        return
    half = 20<=i<=21
    last = i in (7,11,15,19,23,28)
    solos = 12<=i<20
    if half:
        kicks = [0,3,6,11,14]
        chugs = [0,3,6,11,14]
    elif i==28:
        kicks = [0,2,3,6,8,10,11,14]
        chugs = [0,3,6,8,12]
    elif i%2:
        kicks = [0,2,3,6,9,10,14]
        chugs = [0,2,3,6,8,10,11,14]
    else:
        kicks = [0,3,6,8,10,11,14]
        chugs = [0,2,4,6,8,10,11,14]
    for j in kicks:
        hit("kick",b+j/4,.53 if j%2==0 else .435)
    for j in chugs:
        if i==23 and j>=8:
            continue
        n = root if j!=14 or not solos else root+7
        chord(b+j/4,n,(.65 if half else .48 if j==0 else .31),.105 if solos else .117)
    for j in ([0,3,6,8,11,14] if half else range(0,16,2)):
        n = low
        if j==14 and i not in (7,11,19,23):
            n = low+7
        if j==6 and not half and i%2:
            n = low+12
        note(bass,b+j/4,n,.465,.23 if j%4==0 else .201)
    for j in ([8] if half else [4,12]):
        if not (last and j==12):
            hit("snare",b+j/4,.364,-.045)
    if last:
        fill(b+2)
    elif i%4==1:
        hit("snare",b+2.75,.088,-.02)
    for j in range(8):
        sound = "ride" if solos or half else "hat"
        if j in (3,7) and not solos:
            sound="open"
        hit(sound,b+j*.5,.049 if j%2==0 else .033, .39 if sound=="ride" else -.44)
    if i in (22,24,25,26,27) or 16<=i<19:
        for j in (1,5,7,13,15):
            hit("kick",b+j/4,.298)


for i, name in enumerate(bars):
    b = 4*i
    low,root,*pad = harmony[name]
    drums_and_bass(i,b,low,root)
    if i in (0,2,4,8,12,16,20,22,24,26,28,29):
        hit("crash",b,.102 if i%4==0 else .073,.51 if i%8==0 else -.49)
    for k,n in enumerate(pad):
        amount=.065 if (i<4 or 20<=i<24 or i>=29) else .046
        note(strings,b,n,3.27 if i==3 else 3.86 if i<31 else 1.93,amount,(-.71,.48,.75,-.43)[k])
    if i<4:
        # E pedal and accelerating broken chords under the rising mantle.
        a,d,e,g=pad
        notes=[a,e,d,e,g,e,d,e,a,e,d,e,g,e,d,e]
        if i==3:
            notes=[51,57,60,63,66,63,60,57,63,66,69,72,75,78,81,87]
        if i == 3:
            notes = notes[:-2]
        roll(b,[n+12 if i!=3 else n for n in notes],.25,.137,-.26)
        note(organ,b,low+12,3.37 if i == 3 else 3.84,.092,.37)
    elif 4<=i<12 or 24<=i<=28:
        a,d,e,g=pad
        roll(b,[a,d,e,d,g,e,d,e,a,d,e,d,g,e,d,e],.25,.061,-.43)

# A raised seventh curling up into E, then a leap to the dominant. The
# keyboard answers the sustained fiddle notes in the gaps between phrases.
theme = [
    [(0,76,3,-3),(3,75,1),(4,76,2),(6,79,2),(8,83,5,-2),(13,81,1),(14,79,2)],
    [(0,78,3),(3,76,1),(4,74,2),(6,78,2),(8,81,6,-1)],
    [(0,79,3),(3,78,1),(4,76,2),(6,72,2),(8,71,2),(10,72,2),(12,76,3),(15,74,1)],
    [(0,75,7,-3),(7,71,1),(8,66,4),(12,69,2),(14,75,2)],
    [(0,76,3,-5),(3,75,1),(4,76,2),(6,79,2),(8,83,4),(12,86,2),(14,83,2)],
    [(0,79,5),(5,78,1),(6,79,2),(8,81,2),(10,79,2),(12,74,4)],
    [(0,72,2),(2,76,2),(4,81,3,-1),(7,83,1),(8,84,3),(11,83,1),(12,81,2),(14,79,2)],
    [(0,78,3),(3,76,1),(4,75,3),(7,78,1),(8,83,7,-2)]
]
answers = [
    [71,76,79,83,79,76,75,71],
    [69,74,78,81,86,81,78,74],
    [67,71,72,76,79,76,72,71],
    [66,69,71,75,78,81,83,87]
]
for j, events in enumerate(theme):
    b=16+4*j
    melody(b,fiddle,events,.181,.12)
    if j<4 or j==7:
        roll(b+2,answers[j%4],.25,.104,-.42)
    if j>=4:
        # A sustained guitar under the second statement.
        harmony_note = ((71,76),(71,74),(69,72),(71,75))[j-4]
        for k,n in enumerate(harmony_note):
            note(guitar,b+2*k,n,1.86,.069,-.46,-.35)

# The harpsichord breaks loose over a descending sequence. Accelerate the
# arpeggios into six notes per beat for the final turn.
keyboard_solo=[
    [84,79,76,72,71,72,76,79,84,83,81,79,78,79,76,72],
    [78,75,72,69,66,69,72,75,78,81,84,87,90,87,84,81],
    [83,78,75,71,69,71,75,78,83,81,78,75,72,69,66,63],
    [64,67,71,76,79,83,88,86,84,83,81,79,78,76,75,76,78,79,83,79,78,76,72,71],
]
for i, notes in enumerate(keyboard_solo):
    b=48+i*4
    roll(b,notes,4/len(notes),.178,-.18)
    if i%2==0:
        roll(b,[n-12 for n in notes],.25,.085,.32)
    for j,n in enumerate([[64,67,71],[66,69,75],[71,69,66],[67,71,76]][i]):
        note(guitar,b+[0,1.5,3][j],n,[1.42,1.41,.88][j],.097,.43,-1.65 if j==0 else 0)

# Fiddle reply, pivoting through B minor. A whole-tone bend hangs over F#7.
fiddle_solo=[
    [(0,69,1),(1,72,1),(2,76,1),(3,81,1),(4,84,3,-3),(7,83,1),
     (8,81,2),(10,76,1),(11,72,1),(12,69,1),(13,72,1),(14,76,1),(15,81,1)],
    [(0,82,6,-2),(6,78,1),(7,76,1),(8,73,1),(9,70,1),(10,66,1),(11,70,1),
     (12,73,1),(13,76,1),(14,78,1),(15,82,1)],
    [(0,83,3,-1),(3,82,1),(4,83,1),(5,78,1),(6,74,1),(7,71,1),(8,74,2),
     (10,78,2),(12,86,4,-2)],
    [(0,87,4,-1),(4,83,1),(5,81,1),(6,78,1),(7,75,1),(8,72,1),(9,69,1),
     (10,66,1),(11,63,1),(12,59,1),(13,63,1),(14,66,1),(15,71,1)]
]
for i, events in enumerate(fiddle_solo):
    b=64+4*i
    melody(b,fiddle,events,.178,.036)
    n=([69,72,76],[66,70,76],[71,74,78],[71,75,81])[i]
    for offset in [0,1.5,3]:
        for key in n:
            note(organ,b+offset,key,.36,.092,-.49)

# Two bars in half time. The voices swap the top line every two beats,
# then climb together in triplets against the straight double kick.
for j, notes in enumerate([
        [72,76,79,84,83,79,76,72], [67,71,72,76,79,83,84,88],
        [74,76,78,81,86,81,78,76], [74,78,81,86,90,88,86,81],
        [65,69,72,77,81,84,89,88,86,84,81,77], [72,77,81,84,89,84,81,77,72,69,65,64],
        [63,66,69,72,75,78,81,84,87,84,81,78], [75,72,69,66,63,66,69,72,75,78,81,87]]):
    keys = j%2==0
    roll(80+2*j, notes, 2/len(notes), .198 if keys else .155, -.32 if keys else .29, organ if keys else fiddle)
    if j>=4:
        roll(80+2*j,[n-12 for n in notes],2/len(notes),.083, .37 if keys else -.46, guitar if keys else organ)

# Return with the hook harmonised in thirds. Leave space before the last E.
thirds = {66:63,69:66,71:67,72:69,74:71,75:71,76:72,78:74,79:76,81:78,83:79}
for i, events in enumerate(theme[:4]):
    b=96+4*i
    melody(b,fiddle,events,.18,.26)
    melody(b,organ,[(j,thirds[n],d) for j,n,d,*_ in events],.137,-.34)
    if i==3:
        roll(b+2,[66,69,72,75,78,81,84,87],.25,.155,-.21)

melody(112,fiddle,[(0,88,6,-2),(6,86,2),(8,83,2),(10,79,2),(12,76,4)],.178,.12)
roll(112,[76,83,79,76,71,79,76,71,67,71,76,79,83,86,88,83],.25,.136,-.32)
# Descent, then a Picardy third as the last ripples die away.
melody(116,fiddle,[(0,81,3),(3,79,3),(6,76,2),(8,72,4),(12,69,4)],.166,.17)
melody(120,fiddle,[(0,71,3),(3,76,3),(6,79,2),(8,83,4),(12,79,4)],.169,.17)
melody(124,fiddle,[(0,78,4),(4,75,4)],.183,.17)
for i, seq in enumerate([[81,76,72,69,64,69,72,76],[83,79,76,71,67,71,76,79],[83,81,78,75,72,69,66,63]]):
    roll(116+i*4,seq*(2 if i!=2 else 1),.25,.132,-.41)
for n in (52,56,59,64,68,71):
    note(strings,126,n,4.6,.048,.61*np.sin(n))
    note(organ,126,n,2.83,.09,.68*np.cos(2.1*n))
note(bass,126,28,2.84,.224)
note(fiddle,126,76,3.87,.156,.08,-1.64)
chord(126,40,3.3,.146)
roll(126,[64,68,71,76,80,83,88],.1667,.111,-.13)
hit("kick",126,.57)
hit("crash",126,.109,.27)
hit("splash",126,.072,-.54)

# Ring a small glass bell at the start of each duel. The two crystals
# answer one another a tenth apart as the final chord dissolves.
def bell(at, n, level, pan):
    t = seconds(2.77)
    p = TAU * pitch(n) * t
    y = np.sin(p + .62*np.sin(2.01*p)*np.exp(-5*t))
    y += .44*np.sin(2.003*p)*np.exp(-1.37*t)+.32*np.sin(2.71*p)*np.exp(-2.56*t)
    y += .19*np.sin(4.14*p)*np.exp(-4*t)+.14*np.sin(5.73*p)*np.exp(-6*t)
    add(organ,at,y*ease(t*420)*np.exp(-1.93*t)*ease((t[-1]-t)*8),level,pan)


for pos,key in [(0,76),(6,79),(16,83),(48,84),(64,81),(80,79),(88,77),(96,83)]:
    bell(pos,key,.063,-.42 if pos%32 else .54)
bell(126,76,.094,.51)
bell(127,92,.049,-.67)
bell(128.5,88,.042,.57)

# Sweeps of reflected cymbals across the stereo field before each entrance.
for b in (6,16,48,64,96,126):
    y=drum("crash",1)[::-1][-round(2*BEAT*RATE):]
    y = y * ease(np.arange(len(y))[::-1]/210)
    pan=np.linspace(-.84,.84,len(y))
    for side in (-1,1):
        add(cymbals,b-2,y*(1+side*pan),.038,side)


def cabinet(track, points):
    for side in (0,1):
        track[:,side]=filter_sound(track[:,side],points)


# Distinct cabinets for the singing lead and the palm-muted rhythm parts.
cabinet(guitar, [(0,0),(123,.08),(260,.61),(512,.96),(911,1.19),(1390,.93),
                 (1850,.71),(2360,1.02),(3160,.79),(4090,.42),(5500,.091),(7040,0)])
cabinet(rhythm, [(0,0),(69,.05),(114,1.26),(310,.89),(690,.61),(1180,.82),
                 (1620,.94),(2320,1.06),(3110,.91),(4630,.44),(6250,.073),(8100,0)])
cabinet(bass, [(0,0),(26,.66),(51,1.07),(124,.87),(290,.71),(520,.92),
               (925,.63),(1600,.44),(3400,0)])
cabinet(organ, [(0,0),(160,.51),(490,1),(1370,1.04),(3450,.8),(8300,.61),(14700,0)])
cabinet(strings, [(0,0),(148,.43),(320,.94),(1120,1),(3270,.71),(9820,0)])

# Dotted-eighth echoes alternate sides, with a small continuous change in delay.
def echoes(source, amount):
    out = np.zeros_like(source)
    for echo in (1,2,3):
        delay = round(.75 * echo * BEAT * RATE)
        x = np.arange(LENGTH-delay-64)
        offset = x+24+12*np.sin((x/RATE)*TAU*(.64+.32*echo))
        left = offset.astype(int)
        z = (offset-left)[:,None]
        src = source[:,::-1] if echo%2 else source
        out[delay:delay+len(x)] += (src[left]*(1-z)+src[left+1]*z)*(amount*.49**(echo-1))
    return out


def room(source, decay, amount):
    out=np.zeros_like(source)
    t=seconds(decay)
    n=1 << (len(t)+LENGTH).bit_length()
    for side in (0,1):
        ir=noise(t,[(0,0),(260,.37),(910,1),(3150,.84),(6900,.15),(12300,0)])
        ir *= ease((t-.019)/.028)*np.exp(-6.84*t/decay)
        ir *= amount / np.linalg.norm(ir)
        signal=np.fft.rfft(source[:,side],n)
        out[:,side]=np.fft.irfft(signal*np.fft.rfft(ir,n),n)[:LENGTH]
    return out


# Let the key change and the first statement come forward, and keep
# the palm muting behind the soloists. Give the return one last lift.
beat_number = np.arange(LENGTH) / (RATE*BEAT)
dynamics = np.interp(beat_number,[0,8,14,15.98,16,31,47,48,77,80,89,95.97,96,114,116,124,126,133],
                     [.82,.83,.91,.86,1.045,.98,1.,.95,.96,.89,.93,.91,1.045,1.02,.94,.92,1.01,1.])
mix = drums*1.055+cymbals*.93+bass*.965+rhythm*1.07+organ+guitar+strings
mix += echoes(guitar,.213) + echoes(organ,.187)
mix += room(drums+.4*cymbals,.62,.177)
mix += room(guitar+organ+strings+.36*rhythm,2.17,.218)
mix += room(organ+strings,3.46,.108)
mix = mix.astype(np.float64) + fiddle
mix -= mix.mean(axis=0)
mix[-RATE:] *= ease(np.arange(RATE)[::-1,None]/(.72*RATE))
mix = .804*np.tanh(mix*dynamics[:,None]*.815) * 10**(-.5/20)
dest = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "kraken-b.mp3"
dest.parent.mkdir(parents=True,exist_ok=True)
subprocess.run(["ffmpeg","-v","error","-y","-threads","1","-f","f32le","-ar",str(RATE),"-ac","2",
                "-i","pipe:0","-codec:a","libmp3lame","-b:a","320k","-metadata",
                "title=Rhapsody in Ink","-metadata","artist=The Prism Magus",str(dest)],
               input=mix.astype("<f4").tobytes(),check=True)
