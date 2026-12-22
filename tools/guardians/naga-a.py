"""Overture of the Flood. Render the Three Crowns encounter with Python and ffmpeg."""
import os
from pathlib import Path
import subprocess
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

RATE = 44100
LENGTH = 49.1
BPM = 164
STEP = 60 / BPM / 4                         # one sixteenth
TAU = np.pi * 2
N = round(LENGTH * RATE)
rng = np.random.default_rng(23147)
target = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "naga-a.mp3"
stems = {name: np.zeros((N, 2), np.float32) for name in
         ["kit", "brass", "bass", "drive", "key", "lead", "answer", "bow", "room"]}


def stereo(name, at, y, pan, gain):
    start = round(at * STEP * RATE)
    n = min(len(y), N-start)
    if n > 0:
        stems[name][start:start+n] += y[:n, None] * (gain * np.sqrt([1-pan, 1+pan]))


def fade(t, attack, length, tail):
    return np.minimum(1, t/attack) * np.exp(-np.maximum(0, t-length) * 5/tail)


def voice(name, at, midi, duration, gain=1, pan=0, bend=0):
    # Pitch continues to vibrate under the note release.
    length = duration * STEP
    release = dict(lead=.081, answer=.08, bow=.38, key=.116, bass=.03, drive=.068)[name]
    t = np.arange(round((length+release)*RATE)) / RATE
    freq = 440*2**((midi-69)/12)
    tune = 1 + (.0029*pan if name in ("lead", "answer", "drive", "bow") else 0)
    q = TAU*freq*tune*t
    if name == "key":
        # Coupled eight-foot and four-foot courses with near-bridge plucking.
        # The losses increase with the pitch and mode number of each string.
        y = np.zeros_like(t)
        initial = rng.uniform(.129, .153)
        for h in range(1, min(22, int(17600/freq)+1)):
            a = np.sin(h*initial*np.pi) / h**1.03
            p = q*h*(1+.000024*h*h)
            y += a * np.cos(p) * np.exp(-t * (3.1 + h*1.47 + freq*.0019))
            if h < 7 and 2*h*freq < 16500:
                y += a*.32*np.cos(p*2.0034+.36) * np.exp(-t*(4.4+h*2.3))
        y += .145 * rng.normal(size=len(t)) * np.exp(-t*320)
        y += .19 * np.sin(q*1.001) * np.exp(-t*3.4)
        y *= fade(t, .0006, length, release)
    elif name == "bow":
        # Three string desks, slightly spread in pitch and bowing speed.
        y = np.zeros_like(t)
        for ratio in [.9936, 1.001, 1.0064]:
            p = q*ratio + (.0021*freq/5.25)*np.sin(TAU*5.25*t+rng.random()*TAU)
            for h in range(1, min(11, int(15300/freq))):
                y += .233*np.sin(h*p + rng.random()*TAU) / h**.87
        y *= fade(t, min(.105, length*.37), length, release)
        y *= .79 + .21*np.sin(np.minimum(1,t/length)*np.pi)
    elif name in ("lead","answer"):
        guitar = name == "lead"
        speed = (5.92 if guitar else 6.34) + rng.uniform(-.21,.21)
        p = q + (freq/speed)*(.0086 if guitar else .0063)*np.minimum(1, t/.22)*np.sin(TAU*speed*t)
        p += (2**(bend/12)-1)*TAU*freq*.029*(1-np.exp(-t/.029))
        p += .004*TAU*freq*.015*(1-np.exp(-t/.015))
        if guitar:
            string = np.sin(p)+.34*np.sin(2*p+.46)+.33*np.sin(3*p)*np.exp(-2*t)
            string += .29*np.sin(p*1.003)+.21*np.sin(2*p*1.001)*np.minimum(1,2*t)
            pick = rng.normal(size=len(t))*.14*np.exp(-t*370)
            # A second, lower register adds harmonic bite beneath long notes.
            octave = .29*np.tanh(1.87*(np.sin(.5*p)+.52*np.sin(1.5*p)+.27*np.sin(2.5*p)))
            y = np.tanh(1.93*(string+pick)) + .07*np.sin(p) + octave
        else:
            # A brighter bowed lead answers the guitar on the opposite side.
            y = sum(np.sin(h*p) / h**.93 for h in range(1,min(14,int(14500/freq))))
            y += .31*np.sin(p*.995)+.26*np.sin(p*1.9996+.23)
            y = np.tanh(y*1.26)
        y *= fade(t, .003 if guitar else .007, length, release)*(.83+.17*np.exp(-t*7))
    elif name == "bass":
        p = q + .13*(1-np.exp(-90*t))
        y = .58*np.sin(p)+.6*np.tanh(1.49*np.sin(p)+.78*np.sin(2*p)+.42*np.sin(4*p))
        y += .25*np.sin(3*p)*np.exp(-t*13) + .14*np.sin(2*p)
        y *= fade(t, .002, length, release)*(.65+.35*np.exp(-t*5))
    else:
        # Palm-muted fifths with different pick timing for each guitar.
        p = q + .13*(1-np.exp(-110*t))
        y = sum(np.sin(p*h*ratio+.18)/h**.93 for h in range(1,10)
                for ratio in [1, 1.498+pan*.002, 2.003])
        y = np.tanh(2.4*y+.27*rng.normal(size=len(t))*np.exp(-t*177))
        y *= fade(t,.0015,length,release) * (.37+.63*np.exp(-t*(11 if duration<3 else 4.9)))
    stereo(name, at, y, pan, gain)


def filtered(y, spectrum):
    n = len(y)
    f = np.fft.rfftfreq(n, 1/RATE)
    gains = np.interp(f, *zip(*spectrum))
    return np.fft.irfft(np.fft.rfft(y)*gains, n=n)


def drum(kind, at, gain=1, pan=0):
    length = dict(kick=.49, snare=.47, hat=.076, open=.34, splash=1.8, ride=.49, tom=.66, gong=3.18)[kind]
    t = np.arange(round(length*RATE))/RATE
    r = rng.normal(size=len(t))
    if kind == "kick":
        y = np.sin(TAU*(51*t+1.79*(1-np.exp(-50*t))+.62*(1-np.exp(-297*t))))
        y = .92*np.tanh(1.35*y)*np.exp(-t*13.6)
        y += .25*np.diff(r, prepend=0)*np.exp(-t*423)
    elif kind == "snare":
        skin = np.sin(TAU*(181*t+.49*(1-np.exp(-90*t))))+.39*np.sin(TAU*318*t)
        y = .68*skin*np.exp(-t*17.5)+.65*r*np.exp(-t*15.2)
        y = filtered(y, [(0,0),(120,.15),(180,1.29),(500,.88),(900,.36),(2500,.80),(6600,.60),(14200,.15),(19600,0)])
    elif kind == "tom":
        p = TAU*((120+39*pan)*t+.59*(1-np.exp(-55*t)))
        y = (.81*np.sin(p)+.26*np.sin(p*1.57))*np.exp(-t*9)+r*.27*np.exp(-t*116)
    elif kind == "gong":
        y = sum(np.sin(TAU*123.47*h*t+.46*np.sin(22*t))*np.exp(-t*(1.5+.41*h)) / h**.8
                for h in [1,2.018,2.56,3.01,4.35,5.43,7.08,8.1])
        y += r*.23*np.exp(-t*7)
    else:
        rate = dict(open=13.6, hat=58, ride=8.8, splash=2.8)[kind]
        metal = sum(np.sign(np.sin(TAU*t*h)) for h in [229, 341, 457, 523, 811, 952])
        y = filtered(.71*r+.31*metal, [(0,0),(3100,.017),(4700,.38),(8900,.86),(14800,.39),(18000,0)])
        y *= np.exp(-t*rate) * (.68+.32*np.exp(-t*50))
        if kind == "ride":
            y += .134*np.sin(TAU*t*3391)*np.exp(-t*17)
    y *= np.minimum(1,t*1210)*np.minimum(1,(t[-1]-t)*60)
    channel = "brass" if kind in ("hat","open","ride","splash") else "kit"
    stereo(channel, at, y, pan, gain)

# A chord has a bass, the arpeggio (voiced upwards from the bass register)
# and three moving inner voices. Several chords keep E sounding underneath.
chords = {
    "Em":  (28,[52,55,59,64],[55,59,64]),
    "B/E": (28,[51,54,59,63],[54,59,63]),
    "C/E": (28,[52,55,60,64],[55,60,64]),
    "E/G": (31,[55,59,64,67],[55,59,64]),
    "E/D": (26,[50,52,55,59],[55,59,64]),
    "F#o": (30,[54,57,60,64],[57,60,64]),
    "Am":  (33,[57,60,64,69],[57,60,64]),
    "A/G": (31,[55,57,60,64],[55,60,64]),
    "Bs":  (35,[54,59,64,66],[54,59,64]),
    "B":   (35,[54,59,63,66],[54,59,63]),
    "B7":  (35,[54,57,59,63],[57,60,63]),
    "C":   (24,[52,55,60,64],[55,60,64]),
    "D":   (26,[50,54,57,62],[54,57,62]),
    "G/D": (26,[50,55,59,62],[55,59,62]),
    "G":   (31,[55,59,62,67],[55,59,62]),
    "G/B": (35,[55,59,62,67],[55,59,62]),
    "Bm":  (35,[54,59,62,66],[54,59,62]),
    "E7":  (28,[52,56,59,62],[56,59,62]),
    "A#o": (34,[52,55,58,61],[55,58,61]),
    "E":   (28,[52,56,59,64],[56,59,64]),
}
chart = """
Em B/E   C/E F#o   Am E/G   F#o B7
Em E/D   C C       Am F#o   Bs B7
Em G/D   C G/B     Am C     Bs B7
Am D     G C       F#o B7   Em E7
C D      Bm Em     Am D     G B7
Am A/G   F#o B7    Em C     A#o B7
Em E/D   C D       G Bm     C G/B
Am F#o   B7 B      Em B7    Bs E
""".split()
assert len(chart) == 64


def note(symbol):
    return 12*(1+int(symbol[-1]))+"C D EF G A B".index(symbol[0])+symbol.count("#")


def phrase(instrument, start, bars, gain, pan):
    """Each group between bars totals 16, with optional scoops into accents."""
    for i, line in enumerate(bars.split("|")):
        beat = 0
        for token in line.split():
            name, count = token.split("/")
            duration = float(count)
            if name != "-":
                scoop = -2 if name.startswith("~") else 0
                velocity = 1.06 if beat in (0, 8) else .94 if beat % 2 else 1
                gate = .89 if instrument == "key" else .96
                voice(instrument, 16*(start+i)+beat, note(name.strip("~")),
                      duration*gate, gain*velocity, pan, scoop)
            beat += duration
        assert beat == 16, (instrument, start+i, line, beat)


# Four bars over an E pedal. A quill flourish and the first four notes of
# the refrain above the roll, then the full ensemble at 5.854 seconds.
phrase("key",0,"""
E4/1 B4/1 G4/1 E5/1 B4/1 G5/1 E5/1 B5/1 A5/1 G5/1 F#5/1 E5/1 D#5/1 E5/1 F#5/1 B4/1 |
C5/1 G4/1 E5/1 C5/1 G5/1 E5/1 B5/1 G5/1 A5/2 C6/1 A5/1 F#5/1 E5/1 C5/1 A4/1 |
A4/1 C5/1 E5/1 A5/1 C6/1 B5/1 A5/1 E5/1 G5/1 B5/1 G5/1 E5/1 B4/1 G4/1 E4/1 B3/1 |
C4/1 F#4/1 A4/1 C5/1 E5/1 F#5/1 A5/1 C6/1 B5/1 A5/1 F#5/1 D#5/1 B4/1 A4/1 F#4/1 D#4/1
""",.175,-.21)
phrase("answer",2,"""E4/3 B3/1 E4/2 G4/2 B4/4 G4/4 | A4/3 F#4/1 C5/2 A4/2 F#4/3 D#4/1 B3/2 -/2""",.128,.31)

# The rising call and its lower answer in E harmonic minor. The delayed
# entrance below leaves the opening of the lead exposed.
hook = """
E5/3 B4/1 E5/2 G5/2 ~B5/3 A5/1 G5/2 F#5/2 |
E5/4 G5/2 E5/1 D5/1 C5/3 B4/1 A4/2 G4/2 |
A4/3 C5/1 E5/2 G5/2 F#5/2 A5/2 G5/1 F#5/1 E5/1 C5/1 |
B4/3 F#4/1 B4/2 E5/2 F#5/2 G5/1 F#5/1 E5/1 D#5/1 C5/1 B4/1 |
E5/3 B4/1 E5/2 G5/2 ~D6/3 B5/1 A5/2 G5/2 |
E5/6 D5/1 C5/1 D5/3 G4/1 B4/2 D5/2 |
C5/2 E5/1 A5/1 C6/3 B5/1 G5/2 E5/2 C5/2 D5/2 |
E5/6 F#5/1 E5/1 D#5/2 B4/2 F#5/1 G5/1 A5/1 B5/1
"""
phrase("lead",4,hook,.205,-.145)
phrase("answer",4,"""
-/6 E5/2 G5/3 F#5/1 E5/2 D5/2 |
C5/4 E5/2 C5/1 B4/1 G4/2 E4/2 C4/4 |
E4/3 A4/1 C5/2 E5/2 C5/2 F#5/2 E5/1 C5/1 A4/1 F#4/1 |
E4/3 B3/1 E4/2 B4/2 D#5/2 E5/1 D#5/1 C5/1 B4/1 A4/1 F#4/1 |
G4/3 E4/1 G4/2 B4/2 B5/3 G5/1 F#5/2 D5/2 |
C5/6 B4/1 A4/1 B4/3 D4/1 G4/2 B4/2 |
A4/2 C5/1 E5/1 A5/3 G5/1 E5/2 C5/2 G4/2 B4/2 |
B4/6 D5/1 B4/1 A4/2 F#4/2 D#5/1 E5/1 F#5/1 G5/1
""",.132,.37)

# First exchange, descending fifths. Bowed lead takes the melody, the
# right hand on the harpsichord answers between the sustained pitches.
phrase("answer",12,"""
C6/6 A5/2 F#5/3 E5/1 D5/2 A4/2 |
B4/2 D5/2 G5/4 E5/6 D5/1 C5/1 |
A4/3 F#4/1 A4/2 C5/2 D#5/3 B4/1 D#5/2 F#5/2 |
~G5/5 F#5/1 E5/2 G#5/2 B5/2 D6/2 B5/2
""",.21,.22)
phrase("key",12,"""
A4/1 E5/1 C5/1 A5/1 E5/1 C6/1 A5/1 E5/1 D5/1 F#5/1 A5/1 D6/1 C6/1 B5/1 A5/1 F#5/1 |
G5/1 D5/1 B4/1 D5/1 G4/1 B4/1 D5/1 G5/1 E5/1 G5/1 C6/1 E6/1 D6/1 C6/1 B5/1 G5/1 |
F#5/1 A5/1 C6/1 A5/1 F#5/1 E5/1 C5/1 A4/1 B4/1 D#5/1 F#5/1 A5/1 B5/1 A5/1 F#5/1 D#5/1 |
E5/1 F#5/1 G5/1 B5/1 E6/1 B5/1 G5/1 E5/1 D5/1 B4/1 G#4/1 E4/1 D4/1 B3/1 G#3/1 E3/1
""",.162,-.45)

# The larger lyrical arc visits the relative major in half time.
phrase("lead",16,"""
~C6/7 B5/1 A5/3 F#5/1 D5/2 F#5/2 |
B5/6 A5/1 F#5/1 G5/3 B4/1 E5/2 G5/2 |
A5/5 G5/1 E5/2 F#5/4 D5/2 E5/2 |
B4/3 D5/1 G5/3 A5/1 ~B5/4 A5/1 G5/1 F#5/1 D#5/1
""",.205,-.13)
phrase("answer",16,"""
E4/2 G4/2 C5/4 D5/3 C5/1 A4/4 |
F#4/2 B4/2 D5/4 E5/2 G4/2 B4/2 E5/2 |
C5/6 A4/2 D5/2 F#5/2 A5/2 F#5/2 |
D5/3 B4/1 D5/3 E5/1 F#5/4 D#5/1 E5/1 D#5/1 B4/1
""",.143,.31)

# Harpsichord cadenza, with short mordents and exchanges in contrary motion.
phrase("key",20,"""
A4/1 C5/1 E5/1 A5/1 C6/1 B5/.5 C6/.5 B5/1 A5/1 G5/1 A5/1 E5/1 G5/1 C5/1 E5/1 A4/1 C5/1 |
F#4/1 A4/1 C5/1 F#5/1 A5/1 G5/.5 A5/.5 G5/1 F#5/1 D#5/1 F#5/1 B5/1 D#6/1 F#6/1 D#6/1 B5/1 A5/1 |
G5/1 B5/1 E6/1 B5/1 G5/1 E5/1 B4/1 G4/1 E4/1 G4/1 C5/1 E5/1 G5/1 C6/1 E6/1 C6/1 |
A#5/1 G5/1 E5/1 C#5/1 A#4/1 G4/1 E4/1 C#4/1 B3/1 D#4/1 F#4/1 A4/1 B4/1 D#5/1 F#5/1 B5/1
""",.20,-.22)
phrase("lead",20,"""
-/8 E4/2 A4/2 C5/2 E5/2 |
F#5/5 E5/1 C5/2 B4/3 D#5/1 F#5/2 B5/2 |
E6/2 D6/1 B5/1 G5/1 F#5/1 E5/1 D5/1 C5/3 E5/1 G5/2 C6/2 |
A#5/2 C#6/1 E6/1 G5/2 E5/2 F#5/2 B4/2 D#5/2 B4/2
""",.185,.26)

# Reprise. The upper voices trade places, then descend with the guardian.
phrase("lead",24,"""
E5/3 B4/1 E5/2 G5/2 ~B5/3 A5/1 G5/2 F#5/2 |
E5/4 G5/2 E5/1 D5/1 F#5/3 E5/1 D5/2 A4/2 |
B4/3 D5/1 G5/2 B5/2 D6/3 B5/1 A5/2 F#5/2 |
~E6/5 D6/1 C6/2 B5/3 G5/1 D5/2 B4/2 |
A4/1 C5/1 E5/1 A5/1 C6/3 A5/1 F#5/2 A5/2 C6/2 A5/2 |
B5/6 A5/1 G5/1 F#5/2 E5/2 D#5/2 B4/2 |
G5/2 E5/2 B4/2 G4/2 F#4/2 A4/2 B4/2 D#5/2 |
~E5/15 -/1
""",.213,-.19)
phrase("answer",24,"""
G5/3 E5/1 G5/2 B5/2 D6/3 B5/1 B5/2 A5/2 |
G5/4 C6/2 G5/1 F#5/1 A5/3 G5/1 F#5/2 D5/2 |
D5/3 G5/1 B5/2 D6/2 B5/3 F#5/1 F#5/2 D5/2 |
C6/5 B5/1 G5/2 G5/3 D5/1 B4/2 G4/2 |
E4/1 A4/1 C5/1 E5/1 A5/3 E5/1 C5/2 F#5/2 A5/2 F#5/2 |
D#5/6 F#5/1 E5/1 D#5/2 C5/2 B4/2 F#4/2 |
E5/2 B4/2 G4/2 E4/2 D#4/2 F#4/2 A4/2 B4/2 |
B4/8 G#4/7 -/1
""",.148,.35)
phrase("key",29,"""
F#6/1 D#6/1 B5/1 A5/1 F#5/1 D#5/1 C5/1 B4/1 A4/1 F#4/1 D#4/1 C4/1 B3/1 A3/1 F#3/1 D#3/1 |
E3/1 G3/1 B3/1 E4/1 G4/1 B4/1 E5/1 G5/1 A5/1 F#5/1 D#5/1 B4/1 A4/1 F#4/1 D#4/1 B3/1 |
E3/1 B3/1 E4/1 B4/1 E5/1 F#5/1 B5/1 F#5/1 G#5/2 B5/2 E6/4
""",.156,-.32)

for bar in range(32):
    top = 16*bar
    slow = 16 <= bar < 20
    full = 4 <= bar < 29
    for half in range(2):
        t = top+8*half
        chord = chart[2*bar+half]
        bass, keys, bow = chords[chord]
        if bar == 31:
            bass = 28
            if half == 0:
                bow = [54,59,64]
        # Strings in close harmony, doubled at the octave in the reprise.
        for i,key in enumerate(bow):
            voice("bow",t,key,8,.061 if not slow else .093,[-.73,.15,.71][i])
            if 24 <= bar < 30 or slow or bar == 31:
                voice("bow",t,key+12,8 if bar != 31 else 9,.044,[.64,-.26,-.55][i])
        if 4 <= bar < 12 or slow or 24 <= bar < 29:
            pattern = ([0,2,1,2,3,2,1,2] if half == 0 else [3,1,2,1,0,2,1,2])
            for i,k in enumerate(pattern):
                voice("key",t+i,keys[k]+(12 if slow else 0),2.4,
                      .086 if i%4==0 else .064,-.51+.11*(i%3))
        if 20 <= bar < 22 or 12 <= bar < 16:
            for i,k in enumerate([0,2,1,2]):
                voice("key",t+i*2,keys[k]-12,2.9,.095,.45)
        if bar < 4:
            voice("bass",t,bass,7,.155)
            if bar >= 2:
                for side in [-.85,.85]:
                    voice("drive",t,bass+12,4.5,.108,side)
            continue
        # Some quarters tie across the drum accents. Octave skips separate
        # changes in the bass from the rhythm guitars' power chords.
        if slow:
            riff = [(0,3.6),(4,1.8),(6,1.7)]
        elif bar in (20,21):
            riff = [(0,2.6),(3,1.2),(6,1.5)]
        elif bar >= 29:
            riff = [(0,7.93)] if bar != 30 else [(0,3.2),(4,3.2)]
        else:
            riff = [(0,2.6),(3,1.2),(5,1.0),(6,1.49)] if half==0 else [(0,1.59),(2,1.5),(4,2.5),(7,.89)]
        for i,length in riff:
            root = bass+(12 if i==6 else 0)
            voice("bass",t+i,root,length,.228 if i==0 else .184)
            fifth = {"E/D":28,"G/B":31,"E/G":28,"G/D":31,"A/G":33}.get(chord,bass)
            if chord in ("F#o","A#o","B7"):
                fifth = 35 if chord=="B7" else 30 if chord=="F#o" else 34
            for s in [-1,1]:
                voice("drive",t+i+(.022 if s==1 else 0),fifth+12,length,
                      .101 if i==0 else .083,s*.87)
    if bar < 4:
        hits = [[0,6],[0,6,11],[0,3,8,10],[0,3,6,8]][bar]
    elif slow:
        hits = [0,5,6,11,14]
    elif bar >= 29:
        hits = [0,8] if bar!=30 else [0,4,8,12]
    elif bar in (20,21):
        hits = [0,3,6,8,11,14]
    else:
        hits = [0,3,6,8,10,14] if bar%2==0 else [0,2,6,7,8,11,14]
    for i in hits:
        drum("kick",top+i,.59 if i%4==0 else .474)
    if full:
        for i in range(0,16,2):
            kind = "ride" if slow or bar>=24 else "open" if i in (6,14) else "hat"
            drum(kind,top+i,.126 if i%4==0 else .096,.43)
        for i in ([8] if slow else [4,12]):
            drum("snare",top+i,.43,-.12)
        if bar%4==2:
            drum("snare",top+15,.159,.08)
    if bar in (0,2,4,8,12,16,18,20,22,24,26,28,29,31):
        drum("splash",top,.185 if bar%4==0 else .144,-.53 if bar%4==0 else .54)
    if bar in (3,7,11,15,19,23,27,28,30):
        first = {3:4,7:13,11:10,15:12,19:10,23:8,27:13,28:12,30:8}[bar]
        for i in range(first,16):
            amt = (i-first)/(16-first)
            drum("snare" if i < 12 or i==15 else "tom",top+i,.15+.19*amt,.61-1.22*amt)
for at in [0,64,320,464,504]:
    drum("gong",at,.196,.13)
drum("splash",504,.226,-.25)
# The final major third clears the suspended second as the last crown sinks.
for i,key in enumerate([28,40,47,52,56,59,64,71,76]):
    voice("bow",504,key,14,.066,(i%3-1)*.58)
    voice("key",504+i*.123,key,12,.122,(i%4-1.5)*.38)

# EQ and speaker responses. Pad the FFT with silence to prevent the end
# of a ringing note from bleeding into the start of the next encounter.
curves = {
    "drive":[(0,0),(76,.22),(140,1.08),(250,.94),(520,.52),(850,.74),(1720,.94),(2630,.79),(3860,.57),(5200,.23),(6600,.02),(9200,0)],
    "bass":[(0,0),(28,.2),(42,.84),(77,.95),(140,.91),(240,.71),(1200,.62),(4200,.22),(7000,0)],
    "lead":[(0,0),(123,.07),(245,.95),(460,.98),(1350,1),(2320,.81),(3380,.53),(4700,.32),(6100,.11),(8800,0)],
    "answer":[(0,0),(190,.23),(390,.99),(1260,.98),(2770,.76),(4700,.54),(7240,.23),(11200,0)],
    "bow":[(0,0),(75,.71),(190,1),(620,.93),(1820,.72),(5500,.47),(9300,.13),(14900,0)],
    "key":[(0,0),(100,.17),(220,.80),(590,1),(1800,1.07),(3500,.84),(5000,.84),(9700,.57),(14700,.25),(20000,0)],
}
for name, spectrum in curves.items():
    for c in range(2):
        x = np.pad(stems[name][:,c],(0, 2205000-N))
        stems[name][:,c] = filtered(x,spectrum)[:N]
# Leave room for the off-beat guitar accents under the high answers.
stems["lead"] *= .771
stems["answer"] *= .885
stems["drive"] *= 1.26
stems["brass"] *= 1.45
# Dotted eighth-note answers alternate between sides in the gaps.
solo = stems["lead"]+stems["answer"]+.64*stems["key"]
for steps,vol in [(3,.176),(6,.093),(9,.048)]:
    offset = round(steps*STEP*RATE)
    stems["room"][offset:] += solo[:-offset,::-1]*vol
hall = .65*solo+.62*stems["bow"]+.38*stems["kit"]+.23*stems["drive"]+.42*stems["brass"]
for channel in range(2):
    t = np.arange(round(RATE*1.82))/RATE
    ir = rng.normal(size=len(t))*np.exp(-4.95*t)*np.minimum(1,t*17)
    ir = filtered(ir,[(0,0),(220,.09),(410,1),(1500,.9),(5800,.41),(8200,.12),(13300,0)])
    ir *= .204/np.linalg.norm(ir)
    ir[:round(.027*RATE)]=0
    for delay,amp in [(.031,.081),(.045,.103),(.079,.071),(.105,.054)]:
        ir[round((delay+channel*.008)*RATE)] += amp
    size=RATE*52
    signal = hall[:,channel]*.66+hall[:,1-channel]*.34
    response = np.fft.irfft(np.fft.rfft(signal,size)*np.fft.rfft(ir,size),size)
    stems["room"][:,channel] += response[:N]

mix = sum(stems.values())
# A shared gain envelope keeps the centre stable under the double kick.
power = np.mean(mix.reshape(-1,441,2)**2, axis=(1,2))
power = np.sqrt(np.convolve(power,np.hanning(33)/16,"same"))
gain = np.clip((.278/(power+.0001))**.39,.79,1.13)
mix *= np.interp(np.arange(N),441*np.arange(len(gain)),gain)[:,None]
# Shape the three large phrases and let the sink cadence ring freely.
beats = [0,22,45,63,64,112,133,183,192,225,256,284,316,320,352,384,451,464,480,504,520,540]
level = [.89,.84,.88,.95,1.09,.995,1,1.04,1,.965,1.05,.97,1.04,.92,.98,1.09,1.03,.93,.9,1.05,.88,.83]
mix *= np.interp(np.arange(N),np.asarray(beats)*STEP*RATE,level)[:,None]
mix = np.tanh(mix*.91)*.716
mix[-RATE:] *= (.5+.5*np.cos(np.linspace(0,np.pi,RATE)))[:,None]
mix[:441] *= np.linspace(0,1,441)[:,None]
print("Stem RMS", {name: round(float(np.sqrt(np.mean(x*x))),3) for name,x in stems.items()})
print("Master RMS, peak", np.sqrt(np.mean(mix**2)), np.max(abs(mix)))
target.parent.mkdir(exist_ok=True)
subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","f32le","-ar",str(RATE),
                "-ac","2","-i","pipe:0","-threads","1","-c:a","libmp3lame","-b:a","192k",
                "-metadata","title=Overture of the Flood",str(target)],input=mix.astype("<f4").tobytes(),check=True)
