"""Render Toccata for Two Blades. Run with Python, NumPy and FFmpeg."""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
step = 60 / (164 * 4)  # One sixteenth note
rng = np.random.default_rng(41027)
tau = np.pi * 2
samples = round(rate * 49.1)
band = np.zeros((samples, 2), np.float32)
solo = np.zeros_like(band)
room = np.zeros_like(band)


def pitch(note):
    names = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
    return (int(note[-1])+1)*12 + names[note[0]] + ("#" in note) - ("b" in note)


def place(bus, at, wave, gain, pan):
    start = round(rate * step * at)
    n = min(len(wave), samples - start)
    bus[start:start+n] += (gain * wave[:n, None] * np.sqrt([1-pan, 1+pan])).astype(np.float32)


def ramps(t, attack, release):
    return np.minimum(1, t/attack)*np.minimum(1, (t[-1]-t)/release)


def cabinet(y, size):
    # A small speaker loses very high harmonics and has a presence peak.
    window = np.hanning(size)
    bright = np.convolve(y, window/window.sum(), "same")
    window = np.hanning(size*3)
    return 1.14*bright - .23*np.convolve(y, window/window.sum(), "same")


def play(at, length, midi, voice, gain, pan=0, bend=0, interval=7):
    attack = .002
    tail = dict(keys=.054, solo=.024, rhythm=.019, bass=.018,
                arco=.162, bell=.5, stab=.05)[voice]
    t = np.arange(round(rate*(length*step + tail)))/rate
    freq = 440 * 2**((midi-69)/12)
    phase = tau * freq * t
    bus = band
    if voice == "keys":
        # Two ranks of plucked strings with the upper rank lightly detuned.
        wave = np.zeros_like(t)
        for h in range(1, min(19, int(16600/freq))):
            pick = np.sin(.46*h)/(.45*h**1.23)
            phase_h = h*phase*(1+.000032*h*h)
            register = .24*np.sin(phase_h*2.0027+.033*h) if freq*h < 6850 else 0
            wave += pick*(np.sin(phase_h)+register)*np.exp(-t*(3.72+.95*h))
        wave += .146*rng.normal(size=len(t))*np.exp(-t*542)
        wave *= .77
        bus = solo
    elif voice == "solo":
        # A picked guitar string. Pitch rises into a few sustained notes,
        # then the left hand gradually widens the vibrato.
        glide = 1+(2**(bend/12)-1)*np.exp(-t/.032)
        vibrato = np.sin(tau*(5.52*t+.74*t*t))*np.minimum(1, t*6)**2
        phase = np.cumsum(glide+.0071*vibrato+.005*np.exp(-t*66))*(tau*freq/rate)
        wave = np.sin(phase)+.43*np.sin(2*phase+.61)+.25*np.sin(3*phase+.19)
        wave += .22*np.sin(4.003*phase)*np.exp(-t*4.6)+.12*np.sin(5*phase-.3)
        wave += .2*rng.normal(size=len(t))*np.exp(-t*240)
        wave = np.tanh(wave*2.28*np.exp(-.85*t))
        wave -= wave.mean()
        wave = cabinet(wave, 17)*np.exp(-.46*t)
        bus = solo
    elif voice == "rhythm":
        phase *= 1+pan*.005
        wave = np.zeros_like(t)
        for ratio in (1, 2**(interval/12), 2.003):
            p = phase*ratio + rng.uniform(-.24, .24)
            wave += (np.sin(p)+.46*np.sin(2*p)+.23*np.sin(3*p))*np.exp(-1.45*t*ratio)
        wave += rng.normal(size=len(t))*.28*np.exp(-t*148)
        wave = cabinet(np.tanh(1.86*wave), 23)*np.exp(-t*(6.5 if length < 2 else 1.19))
    elif voice == "bass":
        phase += .08*(1-np.exp(-112*t))
        wave = np.tanh(1.48*np.sin(phase)+.48*np.sin(2*phase)+.42*np.sin(3*phase))
        wave += .34*np.sin(phase)+.18*np.sin(phase*6)*np.exp(-t*17)
        wave *= np.exp(-t*.71)
    elif voice in ("arco", "stab"):
        attack = .066 if voice == "arco" else .016
        wave = np.zeros_like(t)
        for k in (1.0046, .9962, 1.):
            pos = phase*k + rng.random()*tau + .074*np.sin(tau*5.12*t+rng.random()*3)
            for h in range(1, 10):
                wave += np.sin(pos*h + .06*h*h)/h**1.11
        wave *= (.4+.066*np.sin(9*t))
        if voice == "stab":
            wave *= np.exp(-7*t)
    else:
        wave = sum(np.sin(phase*h)*np.exp(-t*(1.03+.68*h))/h**.8
                   for h in (1, 2.01, 3.018, 4.28, 6.91, 8.021))
        bus = room
    wave *= ramps(t, attack, tail)
    place(bus, at, wave, gain, pan)


def hit(at, kind, gain=1, pan=0):
    duration = {"kick":.38, "snare":.34, "tom":.49, "hat":.114, "open":.41,
                "crash":2.06, "rise":1.41}[kind]
    t = np.arange(round(duration*rate))/rate
    noise = rng.normal(size=len(t))
    if kind == "kick":
        phase = tau*(50*t + 2.52*(1-np.exp(-42*t)) + .27*(1-np.exp(-426*t)))
        wave = .46*np.sin(phase)*np.exp(-t*12.7)+.12*noise*np.exp(-t*275)
        wave += .12*np.sin(2*phase)*np.exp(-t*33)
    elif kind == "snare":
        phase = tau*(189*t+.72*(1-np.exp(-61*t)))
        wave = (.209*np.sin(phase)+.079*np.sin(phase*1.47))*np.exp(-t*22)
        wave += (.158*noise-.061*np.roll(noise, 2))*np.exp(-t*16.4)
        wave += .08*noise*np.exp(-t*128)
    elif kind == "tom":
        phase = tau*((119-pan*48)*t+.96*(1-np.exp(-51*t)))
        wave = (.249*np.sin(phase)+.08*np.sin(phase*1.58))*np.exp(-t*10)
        wave += .095*noise*np.exp(-t*63)
    else:
        decay = {"hat":45, "open":13, "crash":2.53, "rise":3.5}[kind]
        fizz = np.diff(noise, prepend=0) + .35*(noise-np.roll(noise, 5))
        metal = sum(np.sin(tau*freq*t + 1.3*np.sin(tau*1351*t))
                    for freq in (3641, 5254, 5725, 6251, 7043, 9821))
        wave = (.021*fizz+.011*metal)*np.exp(-t*decay)
        if kind == "rise":
            wave = wave[::-1]
        if kind in ("crash","rise"):
            wave *= 1.45
    place(band, at, wave*ramps(t, .00083, .017), gain, pan)


# Chords are written as a bass note and a close-position string voicing.
# Each change spans two beats. The tonic shifts up a fourth in the reprise.
harmony = {
    "Em":"E1 G3 B3 E4", "Em/D":"D2 G3 B3 E4", "D#o":"D#2 A3 C4 F#4",
    "B":"B1 F#3 B3 D#4", "B7":"B1 A3 D#4 F#4", "B/E":"E1 F#3 A3 D#4",
    "Am":"A1 A3 C4 E4", "Am/E":"E1 A3 C4 E4", "Am/G":"G1 A3 C4 E4",
    "C":"C2 G3 C4 E4", "C/E":"E1 G3 C4 E4", "G/B":"B1 G3 B3 D4",
    "G":"G1 G3 B3 D4", "D":"D2 A3 D4 F#4", "D7":"D2 A3 C4 F#4",
    "F#o":"F#1 A3 C4 F#4", "Bm":"B1 F#3 B3 D4", "E7":"E1 G#3 B3 D4",
    "F":"F1 A3 C4 F4", "Dm":"D2 A3 D4 F4", "Bo":"B1 B3 D4 F4",
    "E":"E1 G#3 B3 E4", "Esus":"E1 A3 B3 E4", "A":"A1 A3 C#4 E4",
}
bars = [
    ("Em","B/E"), ("Am/E","Em"), ("C","Am"), ("D#o","B7"),
    ("Em","Em"), ("C","G/B"), ("Am","F#o"), ("B","B7"),
    ("Em","Em/D"), ("C","G/B"), ("Am","F#o"), ("B7","B"),
    ("C","C"), ("D","D"), ("Bm","Em"), ("D#o","B7"),
    ("Am","D7"), ("G","C"), ("F#o","B7"), ("Em","E7"),
    ("Am","Am"), ("F","C/E"), ("Dm","Bo"), ("E","E7"),
    ("Am","Am/G"), ("F","C/E"), ("Dm","Bo"), ("Esus","E7"),
    ("F","Dm"), ("Bo","E7"), ("Am","Am/G"), ("F","E7"),
]


def line(bar, notes, voice="solo", gain=.148, pan=.196, transpose=0, offset=0):
    """One bar of sixteenths. A slash gives the length, ~ a bend from below."""
    pos = 0
    for token in notes.split():
        key, _, hold = token.partition("/")
        length = float(hold or "1")
        if key != "-":
            bend = -1.81 if key.startswith("~") else 0
            note = pitch(key.strip("~"))+transpose
            emphasis = 1 if pos%4==0 else (.95 if pos%2==0 else .885)
            if voice == "keys":
                emphasis *= rng.uniform(.92, 1.055)
            play(16*bar+offset+pos, length*.96, note, voice, gain*emphasis, pan, bend)
        pos += length
    assert abs(pos-16) < .001, (bar, pos, notes)


# Opening pedal point. The right hand steals one note from the descending
# violin line at a time, breaking into a diminished run above the drum fill.
for bar, notes in enumerate((
    "E4 B4 G4 B4 E5 B4 G4 B4 D#5 B4 F#4 B4 A4 F#4 D#4 B3",
    "E4 A4 C5 E5 A5 E5 C5 A4 B4 E5 G5 B5 E6 B5 G5 E5",
    "C5 E5 G5 C6 B5 G5 E5 C5 A4 C5 E5 A5 G5 E5 C5 A4",
    "D#4 F#4 A4 C5 D#5 F#5 A5 C6 B5 A5 F#5 D#5 B4 D#5 F#5 A5"
)):
    line(bar, notes, "keys", .159, -.4)
for bar, notes in enumerate((
    "E5/6 B4/2 ~D#5/6 -/2", "C5/6 A4/2 B4/8",
    "G4/3 G4 E5/4 C5/3 B4 A4/2 C5/2", "F#5/4 D#5/2 C5/2 B4/3 - B4/2 D#5/2",
)):
    line(bar, notes, "solo", .119, .33)

# Two related four-bar phrases, each beginning with a leap away from the
# tonic. The falling semitone anticipates the leading note in the cadence.
theme = [
    "~E5/3 B4 G5/4 F#5/2 E5 D#5 E5/3 B4",
    "C5/3 E5 G5/2 A5/2 B5/4 A5 G5 F#5 G5",
    "A5/3 E5 C5/2 E5/2 F#5/3 G5 A5/2 C6/2",
    "B5/5 A5 G5 F#5 D#5/3 C5 B4/2 D#5/2",
    "~E5/3 B4 G5/4 B5/3 A5 G5 F#5 E5 D5",
    "E5/4 C6/3 B5 B5/2 A5 G5 D5/2 G5/2",
    "A5/2 C5 E5 A5/3 G5 F#5/2 A5/2 C6/2 A5/2",
    "B5/3 A5 F#5 D#5 B4 A4 F#4/2 B4/2 D#5 F#5 A5 B5",
]
counterpoint = [
    "B4/3 G4 E5/4 D#5/2 B4 A4 B4/3 G4",
    "G4/3 C5 E5/2 F#5/2 G5/4 F#5 E5 D5 E5",
    "E5/3 C5 A4/2 C5/2 C5/3 E5 F#5/2 A5/2",
    "F#5/5 F#5 E5 D#5 B4/3 A4 F#4/2 B4/2",
]
for i, melody in enumerate(theme):
    line(4+i, melody)
    if i < 7:
        line(20+i, melody, "solo", .156, .18, 5)
    if i >= 4:
        line(4+i, counterpoint[i-4].replace("D#5","D5") if i==4 else counterpoint[i-4], "keys", .078, -.46)
    if i < 4:
        line(20+i, counterpoint[i], "solo", .078, -.33, 5)
    elif i < 7:
        line(20+i, melody, "keys", .087, -.39, -7)
line(27,"E6/4 D6 C6 B5 A5 G#5/3 F5 E5/2 G#5/2")

# In the middle eight the instruments trade lead and accompaniment. The
# harpsichord crosses the guitar twice in the descending sequence.
duet = [
    ("C5 G4 E5 G4 G5 E5 C6 B5 A5 G5 E5 G5 C5 E5 G5 B5",
     "G4/6 E4/2 G4/3 C5 E5/2 G5/2"),
    ("D5 A4 F#5 A4 A5 F#5 D6 C6 B5 A5 F#5 A5 D5 F#5 A5 C6",
     "A4/6 F#4/2 A4/3 D5 F#5/2 A5/2"),
    ("B5/4 F#5/2 D5/2 E5/4 G5/2 B5/2",
     "B4 F#5 D5 B4 A4 B4 D5 F#5 E5 B4 G4 E4 G4 B4 E5 G5"),
    ("A5/4 F#5/2 D#5/2 B4/3 D#5 F#5/4",
     "A5 F#5 D#5 C5 A4 C5 D#5 F#5 B5 A5 F#5 D#5 B4 D#5 F#5 B5"),
    ("C6 E5 A5 E5 G5 E5 F#5 E5 F#5 D5 A5 D5 C6 A5 F#5 D5",
     "~A5/6 E5/2 D5/3 F#5 A5/2 C6/2"),
    ("B5 D5 G5 D5 F#5 D5 E5 D5 E5 C5 G5 C5 B5 G5 E5 C5",
     "G5/6 D5/2 C5/3 E5 G5/2 B5/2"),
    ("A5/3 C6 F#5/2 A5/2 F#5/3 D#5 B4/2 A4/2",
     "A5 C6 A5 F#5 C5 A4 F#4 A4 B4 D#5 F#5 A5 B5 A5 F#5 D#5"),
    ("G4 B4 E5 G5 B5 E5 G5 B5 D6 B5 G#5 E5 D5 B4 G#4 E4",
     "~E5/3 G5 B5/3 G5 G#5/2 B5/2 D6 B5 G#5 B5"),
]
for i,(keys, guitar) in enumerate(duet):
    lead = i%4 < 2
    line(12+i,keys,"keys",.172 if lead else .095,-.425)
    line(12+i,guitar,"solo",.101 if lead else .159,.28)

for i, melody in enumerate((
    "A5/2 C6/2 F6/4 D6/3 C6 A5/2 F5/2",
    "D5/2 F5/2 B5/3 A5 G#5 F5 E5 D5 B4 D5 E5 G#5",
    "~A5/6 E5/2 C5/4 E5/2 A5/2",
    "F5/3 A5 C6 A5 F5 D5 E5/3 G#5 B5 G#5 E5 B4",
)):
    line(28+i, melody)

# A moving bass under the faster passages, with palm-muted guitars
# accenting the offbeats. The rhythm drops to half time for the duet.
for bar, changes in enumerate(bars):
    base = bar*16
    opening = bar < 4
    duet = 12 <= bar < 20
    close = bar >= 28
    for half, name in enumerate(changes):
        at = base+half*8
        bass, low, middle, high = map(pitch, harmony[name].split())
        fifth = 6 if name.endswith("o") else 7
        for idx, key in enumerate((low, middle, high)):
            play(at, 7.89, key+12, "arco", .036 if opening or duet else .041, [-.52, .47, .16][idx])
        if opening or close:
            play(at, 7.8, low, "arco", .06, -.17)
        if not opening:
            for k in ([0, 3, 6] if not duet else [2, 6]):
                play(at+k, 1.12, (low, middle, high)[k//3], "stab", .059, .38)
        if opening:
            beat_pattern = [0, 6] if bar == 3 else [0]
        elif close:
            beat_pattern = [0, 3, 6] if bar < 31 else [0, 2, 4]
        elif duet:
            beat_pattern = [0, 2, 4, 6]
        else:
            beat_pattern = ([0, 2, 3, 4, 6, 7], [0, 2, 4, 5, 6],
                            [0, 2, 4, 6, 7], [0, 1, 2, 4, 6])[bar%4]
        for j, k in enumerate(beat_pattern):
            spacing = (beat_pattern+[8])[j+1]-k
            jump = 12 if k==6 else fifth if k==4 else 0
            punch = 1 if k==0 else .84 if k%2==0 else .68
            play(at+k, spacing*.88, bass+jump, "bass", .174*punch, -.036)
            if opening and bar != 3:
                continue
            if duet and k in [2,6]:
                continue
            if bar == 31 and half and k:
                continue
            for side in (-.835,.835):
                hold = (3.26 if k==0 and (duet or close) else spacing*.84)
                # The bass plays inversions beneath the guitar's root and fifth.
                root = pitch(harmony[name.split("/")[0]].split()[0])
                play(at+k+rng.uniform(.011,.084),hold,root+12,"rhythm",
                     (.081 if duet else .117)*punch,side,interval=fifth)
        # The accompaniment changes register in the reprise. On every
        # fourth beat it crosses briefly above the guitar.
        if bar in range(4,12) or bar in range(20,32):
            arp = [low, middle, high, middle, low+12, high, middle, high]
            if half:
                arp = [low, high, middle, high, low+12, middle+12, high+12, middle+12]
            octave = 12 if bar%4 in (0, 3) else 0
            if close:
                octave = 12
            for k, key in enumerate(arp):
                play(at+k, 1.72, key+octave,"keys", (.092 if close else .071)*(.86+.16*(k%4==0)), -.47)
        if bar in (0, 1, 4, 8, 12, 20, 24, 28, 30) and half == 0:
            play(at, 9, high+24, "bell", .071, .46)

    if bar in (0, 2, 4, 8, 12, 16, 20, 24, 26, 28, 29, 30, 31):
        hit(base, "crash", .84 if bar in (2,12,16) else 1.07, .42 if bar%8 else -.37)
    if bar in (3, 11, 19, 27, 31):
        hit(base+.55, "rise", .74, -.26)
    fill = bar in (3, 7, 11, 15, 19, 23, 27, 29, 31)
    if opening:
        kicks = [0, 8] if bar < 2 else [0, 3, 6, 8, 10]
        snares = [4] if bar == 3 else []
    elif duet:
        kicks, snares = [0, 3, 6, 10, 12, 14], [8]
    elif close:
        kicks, snares = [0, 3, 6, 8, 11, 14], [4, 12]
    else:
        kicks = ([0, 2, 3, 6, 7, 8, 10, 11, 14],
                 [0, 3, 6, 8, 10, 13, 14],
                 [0, 2, 6, 7, 8, 9, 10, 13, 15],
                 [0, 1, 2, 6, 8, 10])[bar%4]
        snares = [4,12]
    for k in kicks:
        if not fill or k < 12:
            hit(base+k, "kick", .96 if k%2==0 else .76)
    for k in snares:
        if not fill or k < 12:
            hit(base+k+.031,"snare",1.03,-.14)
            hit(base+k-.11,"snare",.17,.21)
    if not opening:
        for k in range(0, 12 if fill else 16, 2):
            hit(base+k+.018, "open" if k%8==6 else "hat",
                .76 if k%4 else .94, .48)
            if duet and k%4:
                hit(base+k+1, "hat", .5, .59)
    if fill:
        for j in range(4):
            hit(base+12+j, "snare" if j < 2 else "tom", .81+.055*j, -.45+j*.29)
        if bar in (3, 11, 19, 27):
            hit(base+13.5, "snare", .58, -.12)
            hit(base+15.5, "kick", .82)
    elif bar in (1, 2):
        for j in (0, 3, 8, 11, 13):
            hit(base+j, "tom", .69, j/13-.5)

# The last V resolves to major, with a rolled harpsichord chord and bell.
hit(512, "kick", 1.15)
hit(512, "crash", 1.2, -.26)
hit(512.3, "tom", .62, .32)
play(512, 13, pitch("A1"), "bass", .161)
play(512, 14, pitch("A5"), "solo", .138, .17, -1)
for side in [-.75,.75]:
    play(512, 12, pitch("A2"), "rhythm", .099, side)
for i, note in enumerate(["A2","E3","A3","C#4","E4","A4","C#5","E5","A5","E6"]):
    play(512+.24*i, 16, pitch(note), "keys", .132, -.5+i*.087)
    if i < 8:
        play(512, 16-i*.15, pitch(note), "arco", .045, -.45+.123*i)
play(513, 16, pitch("A5"), "bell", .121, -.32)

# Reflections in the hall, then a dotted-eighth echo of the two soloists.
for delay, gain in [(.75,.177), (1.5,.083), (2.25,.044)]:
    n = round(delay*4*step*rate)
    room[n:] += solo[:-n,::-1] * gain * ([1.29,.67] if delay==.75 else [.63,1.32])
for delay, gain in [(.029,.089),(.043,.083),(.063,.071),(.079,.058),(.101,.042)]:
    n = round(delay*rate)
    room[n:] += (solo[:-n,::-1]+band[:-n,::-1]*.61)*gain
for delay in [.093, .153, .191, .247, .347]:
    n = round(delay*rate)
    room[n:] += room[:-n,::-1]*.216
# Drop in volume beneath the middle exchange, then climb into the
# transposed return. Leave the final sustained chord room to decay.
position = np.arange(samples)/(rate*step*16)
level = np.interp(position, [0, 2, 3.7, 4, 11.92, 12.12, 14, 16, 19.52, 20, 26, 28, 30, 32],
                  [.76, .82, .87, 1.02, 1., .76, .86, .79, .89, 1.03, 1.025, 1.07, .99, .92])
mix = (band + solo*.94 + room) * level[:,None]

# Smooth the hardest drum transients and leave headroom for MP3 reconstruction.
mix -= np.mean(mix, axis=0)
mix = .682*np.tanh(1.12*mix)
mix[:60] *= np.linspace(0,1,60)[:,None]
mix[-rate:] *= np.linspace(1,0,rate)[:,None]**1.45
output = Path(__file__).resolve().parents[2]/"sounds"/"guardians"/"mantis-a.mp3"
output.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(rate),"-ac","2",
                "-i","-","-c:a","libmp3lame","-b:a","192k","-threads","1",
                "-metadata","title=Toccata for Two Blades",str(output)],
               input=mix.astype("<f4").tobytes(), check=True)
