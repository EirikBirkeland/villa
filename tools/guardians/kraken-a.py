"""The Sea Runs Red. A 6/8 concerto for the Scarlet Kraken.

Run with Python, NumPy and ffmpeg. No samples or temporary files.
Tempo 186 quarter notes per minute, or 124 dotted quarters.
All score positions and lengths below are in sixteenths.
"""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"

import numpy as np

rate = 44100
tick = 60 / (186 * 4)
length = round(rate * 49.1)
tau = 2 * np.pi
rng = np.random.default_rng(68495)
tracks = {k: np.zeros((2, length), dtype=np.float32)
          for k in ("lead", "guitar", "strings", "bell", "bass", "kit", "metal")}
duck = np.ones(length, dtype=np.float32)


def record(track, when, wave, gain, pan=0):
    start = max(0, round(when * tick * rate))
    n = min(len(wave), length - start)
    part = wave[:n] * gain
    tracks[track][0, start:start+n] += part * np.sqrt(1 - pan)
    tracks[track][1, start:start+n] += part * np.sqrt(1 + pan)


def play(track, when, note, steps, level, pan=0, bend=0, mute=False, interval=7):
    """Bend starts this many semitones below the written pitch."""
    tails = dict(lead=.046, guitar=.038, strings=.135, bell=.42, bass=.026)
    attack = dict(lead=.004, guitar=.003, strings=.038, bell=.002, bass=.002)
    tail = tails[track]
    duration = steps * tick
    t = np.arange(round(rate * (duration + tail))) / rate
    f = 440 * 2 ** ((note - 69) / 12)
    clock = t * f
    env = np.minimum(1, t / min(attack[track], .22 * duration))
    env *= np.clip((duration + tail - t) / tail, 0, 1) ** 1.45
    if track == "lead":
        # A late, widening vibrato on held notes, and a faint pick transient.
        shift = (2**(-bend/12) - 1) * np.exp(-t * 34)
        vibrato = np.sin(tau * (5.62 * t + .09*t*t)) * np.clip((t-.05)*6, 0, 1)
        p = tau * f / rate * np.cumsum(1 + shift + .0081 * vibrato)
        strike = np.exp(-t*25)
        pickups = (np.sin(p + .18*np.sin(p*2.002)) + .38*np.sin(2*p+.2)
                   + .24*np.sin(2.999*p+.4) + .11*np.sin(4.001*p)
                   + .29*strike*np.sin(5.007*p))
        pickups += rng.normal(size=len(t)) * np.exp(-t*212)*.18
        y = np.tanh((2.26+.8*strike) * pickups)
        y *= (.87+.13*np.exp(-15*t)) * np.exp(-.56*t)
    elif track == "guitar":
        # Independent, slightly out-of-tune rhythm takes on the two sides.
        p = tau * (clock*(1+pan*.0034) + .064*(1-np.exp(-49*t)))
        wire = np.sin(p) + .45*np.sin(2*p+.28) + .25*np.sin(3.004*p)
        wire += .14*np.sin(5.011*p) + .13*np.sin(p*7.02)*np.exp(-9*t)
        if not mute:
            upper = p * 2**(interval/12)
            wire += .76*np.sin(upper) + .22*np.sin(upper*3.002)
        wire += rng.normal(size=len(t)) * np.exp(-t*90)*.22
        y = np.tanh(2.9*wire)*np.exp(-t*(9.4 if mute else 1.78))
    elif track == "strings":
        # Bowed section with different vibrato speeds at the two desks.
        y = 0
        for detune in (-.004,.004):
            phase = rng.random()*tau
            p = tau*clock*(1+detune) + f*.00073*np.sin(tau*(5.05+rng.normal()*.27)*t + phase)
            p += rng.random()*tau
            for h in range(1, min(12, int(13200/f))):
                y += np.sin(h*p + .001*h*h) * (.54/h**.94)
        y *= (1 - .29*np.exp(-t*5))*(1+.061*np.sin(19*t+phase))
    elif track == "bass":
        p = tau * clock + .15*(1-np.exp(-43*t))
        y = np.tanh(1.49*np.sin(p)+.52*np.sin(2*p)+.28*np.sin(3*p))
        y += (.24*np.sin(p*4.002)+.11*np.sin(p*7))*np.exp(-15*t)
        y *= np.exp(-1.93*t)
    else:
        # A ship's bell. Its lowest partial sounds an octave below the strike.
        y = sum(g*np.sin(tau*clock*r)*np.exp(-t*d)
                for r,g,d in ((.5,.4,1.95),(1,.68,1.38),(1.194,.18,3),
                              (2.007,.48,2.8),(2.64,.17,3.13),(3.87,.19,4.4),
                              (5.36,.15,6),(7.3,.12,9)))
    record(track, when, y*env, level, pan)


def drum(kind, when, gain, pan=0, pitch=0):
    duration = dict(kick=.41, snare=.33, hat=.113, ride=.47, crash=1.72,
                    tom=.53, swell=1.36)[kind]
    t = np.arange(round(rate*duration))/rate
    n = rng.normal(size=len(t))
    track = "kit"
    if kind == "kick":
        wave = np.sin(tau*(47*t+2.54*(1-np.exp(-47*t))))*np.exp(-t*11)
        wave += .51*n*np.exp(-337*t) + .25*np.sin(tau*99*t)*np.exp(-32*t)
        i = round(tick*rate*when)
        duck[i:i+len(t)] = np.minimum(duck[i:i+len(t)], 1-.29*np.exp(-t*16))
    elif kind == "snare":
        phase = tau*((188+pitch)*t+.53*(1-np.exp(-75*t)))
        wave = (.63*np.sin(phase)+.33*np.sin(1.66*phase))*np.exp(-t*21)
        wave += .45*(n+.36*np.roll(n,1))*np.exp(-t*15)
        wave += .29*n*np.exp(-t*87)
    elif kind == "tom":
        phase = tau*(pitch*t+.83*(1-np.exp(-39*t)))
        wave = (np.sin(phase)+.31*np.sin(phase*1.64))*np.exp(-9*t)+.24*n*np.exp(-115*t)
    else:
        track = "metal"
        wave = .27*(n-np.roll(n,1))+.09*n
        if kind == "swell":
            wave = (.19*n+.11*np.roll(n,2)+.105*np.roll(n,3))*(t/duration)**2
        elif kind == "ride":
            wave += .19*np.sin(tau*4311*t)*np.exp(-t*34)
            wave *= np.exp(-t*9.6)
        else:
            wave *= np.exp(-t*(3.5 if kind=="crash" else 44))
    env = np.minimum(1,t*790)*np.minimum(1,(t[-1]-t)*87)
    record(track, when, wave*env, gain, pan)


# Bass and three independent inner voices. A slash bass in the ascent
# keeps the line moving when the guitar returns to its first phrase.
harmony = {
    'Em': (28,52,59,67), 'C': (36,52,60,67), 'D': (38,54,62,69),
    'G': (31,55,59,62), 'Am': (33,52,60,69), 'B': (35,51,59,66),
    'B7': (35,51,57,66), 'Fs': (30,54,60,69), 'Em/G': (31,52,59,64),
    'Ds': (39,51,60,66), 'D/Fs': (30,54,62,69)
}
hymn = "Em C G D Em/G Am C B7".split()
answer = "Em C G D Em Am Fs B7".split()
bridge = "C D Em Em/G C Am Fs B7".split()
solo = "Em D/Fs Em/G Am Ds B7".split()
score = "Em Em C Fs B B7".split() + hymn + answer + bridge + solo + answer + "C Am B B7 Em".split()
assert len(score) == 49


def riff(bar, chord):
    beat=bar*12
    intro=bar<6
    bridge=22<=bar<30
    ending=bar>=44
    root,a,b,c=harmony[chord]
    if bar==48:
        return
    # Cross-rhythm in the opening, an open half-time bridge, then a
    # sixteenth-note gallop beneath the solo violin and electric guitar.
    if intro:
        kicks = ([0,6] if bar<4 else [0,3,6,8,10])
        pattern = [(0,3),(6,2),(9,1)]
    elif bridge:
        kicks = [0,4,9,10] if bar%2 else [0,5,8]
        pattern = [(0,5.4),(6,2.6),(9,2.7)]
    elif ending:
        kicks = [0,6] if bar<47 else [0,4,6,8,9,10,11]
        pattern = [(0,4.2),(6,4.8)]
    else:
        kicks = ([0,3,4,7,9,10] if bar%2 else [0,2,3,5,8,10])
        pattern = [(0,1.76),(2,.88),(3,.89),(4,1.57),(6,1.6),(8,1),(9,.91),(10,1.58)]
        if 30<=bar<36:
            pattern = [(k,1.65 if k%6==0 else .86) for k in (0,2,3,4,5,6,8,9,10,11)]
    for j in kicks:
        drum("kick",beat+j,.444 if j%6==0 else .334)
    for j,d in pattern:
        octaves = 12 if j in (4,9) else 0
        play("bass",beat+j,root+octaves,d,.238 if j%6==0 else .182)
        if bar<2:
            continue
        guitar_root = {"D/Fs":38,"Em/G":40}.get(chord, root+12 if root<36 else root)
        for side in (-.92,.92):
            play("guitar",beat+j+.067*(side+1),guitar_root,d,
                 .196 if j%6==0 else .152,side,mute=d<1.7,
                 interval=6 if chord in ("Fs","Ds") else 7)
    if bar>=3:
        drum("snare",beat+6,.407,-.09)
        if bar%4==1 and not bridge:
            drum("snare",beat+11,.151,.08,15)
    if bar in (0,3,6,10,14,18,22,26,30,34,36,40,44,47):
        drum("crash",beat,.212,-.58 if bar%4 else .54)
    if bar>=4:
        for j in range(0,12,2):
            level=.181 if j%6==0 else .129
            drum("ride" if bar>=30 or bridge else "hat",beat+j,level,.41)
    if bar in (5,13,21,29,35,43,47):
        for j in range(6):
            drum("tom",beat+j+6,.228+j*.016,.65-j*.25,176-19*j)
            if j in (1,3,5):
                drum("snare",beat+j+6,.181,-.18,j*3)
    # Legato strings turn into short repeated bows during the solo.
    for i,note in enumerate((a,b,c)):
        level = .074 if intro or bridge else .050
        for offset in ([0,3,6,9] if 30<=bar<36 else [0]):
            play("strings",beat+offset,note,1.78 if offset or 30<=bar<36 else 11.59,
                 level,(-.64,.45,-.19)[i])
    if intro:
        for j in range(12):
            key=(a,b,c,b,a,b,c,b,c,b,c,b)[j]
            play("strings",beat+j,key,1.09,.068+.014*bar,-.22)
        if bar%2==0:
            play("bell",beat,b+12,21,.135,-.28)
    elif not bridge and bar<44:
        for j,key in zip((0,3,6,8,10),(a,b,c,b,a)):
            play("bell",beat+j,key+12,2.76,.039,-.48)


for bar,chord in enumerate(score):
    riff(bar,chord)
for peak in (6,22,30,36,44,48):
    drum("swell",peak*12-1.36/tick,.21,.23)


# The main subject leaps down a fourth and hauls back up the scale.
# D-sharp leads back into E. The final return adds a lower counterpoint.
subject = [
    ("31224", 76,71,76,78,79),
    ("231312", 81,79,76,72,74,76),
    ("332112", 79,83,81,79,78,76),
    ("62112", 78,74,76,78,79),
    ("411312", 83,81,83,84,83,79),
    ("31224", 81,76,81,83,84),
    ("312222", 84,83,81,79,76,72),
    ("422112", 75,78,81,78,76,75)
]
second = subject[:3] + [
    ("321312", 81,78,74,78,79,81),
    ("31224", 83,76,79,83,88),
    ("321312", 88,86,84,83,81,79),
    ("222222", 81,84,90,88,86,84),
    ("312312", 83,81,78,75,76,78)
]
counter = [
    ("31224", 71,67,71,74,76),
    ("231312", 76,72,67,64,67,72),
    ("332112", 74,79,78,76,74,71),
    ("321312", 78,74,69,74,76,78),
    ("31224", 79,71,76,79,83),
    ("321312", 84,83,81,79,76,72),
    ("222222", 72,78,84,81,78,72),
    ("312312", 78,75,71,66,67,69)
]
# Broad answering tune for the bowed strings, then violin and guitar
# trade broken chords over a rising bass and a diminished seventh.
sea_song = [
    ("633",79,76,79),
    ("4116",81,79,78,74),
    ("3342",71,76,79,81),
    ("9111",83,79,81,83),
    ("633",84,83,79),
    ("4242",81,76,72,74),
    ("333111",78,81,84,81,79,78),
    ("633",75,71,75)
]
runs = [
    [64,71,76,79,83,88, 86,83,79,76,74,71],
    [66,69,74,78,81,86, 88,86,81,78,74,69],
    [67,71,76,79,83,88, 91,88,83,79,76,71],
    [69,72,76,81,84,88, 93,88,84,81,76,72],
    [75,78,81,84,81,78, 81,84,87,90,87,84],
    [83,81,78,75,71,66, 63,66,69,71,75,78]
]


def phrase(bar, line, voice="lead", gain=.185, pan=.025, transpose=0):
    offset = 0
    rhythm, *notes = line
    assert len(rhythm) == len(notes)
    for note,duration in zip(notes,map(int,rhythm)):
        emphasis = 1.095 if offset%6==0 else .951
        play(voice,bar*12+offset,note+transpose,duration-.113,
             gain*emphasis,pan,1.29 if duration>=4 and note>=78 else 0)
        offset += duration
    assert offset == 12


for i in range(8):
    phrase(6+i,subject[i])
    phrase(14+i,second[i])
    phrase(14+i,counter[i],"strings",.102,-.28)
    phrase(22+i,sea_song[i],"strings",.188,-.25)
    phrase(22+i,sea_song[i],"strings",.126,.47,-12)
    phrase(36+i,second[i],gain=.194)
    phrase(36+i,counter[i],gain=.093,pan=-.37)
    phrase(36+i,second[i],"strings",.083,.29)
    # A guitar answering the strings in every other bar of the bridge.
    if i%2:
        root,a,b,c=harmony[score[22+i]]
        for k,note in enumerate((a,b,c,a+12,c,b)):
            play("lead",(22+i)*12+6+k,note+12,.88,.114,.32)
for i,notes in enumerate(runs):
    lead = i not in (1,3)
    line=("1"*12,*notes)
    phrase(30+i,line,"lead" if lead else "strings",.157 if lead else .2,.18 if lead else -.35)
    phrase(30+i,line,"strings" if lead else "lead",.084,-.35 if lead else .28,-12)
for i,note in enumerate((63,66,69,72,75,78,81,84,83,81,78,75)):
    play("lead",60+i,note,.944,.077+.006*i,.18)
for i,line in enumerate([
    ("31224",79,76,79,83,84),
    ("633",81,76,72),
    ("3126",75,78,81,83),
    ("312222",87,83,81,78,75,71)
]):
    phrase(44+i,line)
    phrase(44+i,line,"strings",.146,-.14,-12)

# Final E minor chord at 46.45 s. Low bell and high strings outlast the amplifier.
end=48*12
drum("kick",end,.624)
drum("crash",end,.234,.37)
drum("tom",end,.231,-.44,96)
play("bass",end,28,17,.346)
play("lead",end,76,16,.216,.12,.54)
for pan in (-.78,.78):
    play("guitar",end,40,16,.134,pan)
for i,note in enumerate((40,52,59,67,71,76,88)):
    play("bell",end+.022*i,note,26,.148 if i in (1,5) else .072,.74-.225*i)
    play("strings",end,note,17.4,.067,-.74+.225*i)


def equalize(track, points):
    """Interpolate dB gains in frequency, with independent left/right spectra."""
    freqs,gains = zip(*points)
    spectrum = np.fft.rfftfreq(length,1/rate)
    curve = 10**(np.interp(spectrum,freqs,gains) / 20)
    for channel in track:
        channel[:] = np.fft.irfft(np.fft.rfft(channel)*curve, n=length)


def echo(dest, source, delay, level):
    samples = round(rate * delay)
    dest[:,samples:] += source[::-1,:-samples]*level


# Different cabinet responses for the two guitar parts. Leave a clear band for
# the melody in the middle of the rhythm mix. Keep the low end out of the room.
equalize(tracks["guitar"],[(0,-70),(65,-37),(111,-4),(260,0),(545,-5),(900,-1),
                            (1450,-2),(2600,2),(3400,-1),(4500,-7),(6800,-29),(9600,-64)])
equalize(tracks["lead"],[(0,-65),(132,-22),(286,0),(900,1),(1750,0),(2480,1.5),
                          (3310,-1),(4140,-8),(5730,-24),(8700,-67)])
equalize(tracks["strings"],[(0,-50),(130,-6),(280,0),(1440,-1),(4000,-4),(9850,-32)])
equalize(tracks["metal"],[(0,-27),(370,-17),(2650,-5),(5230,-1),(9800,0),(16000,-12),(20000,-48)])
equalize(tracks["kit"],[(0,-64),(29,-22),(49,1.6),(285,0),(1600,-3),(4700,0),(10900,-3),(16400,-18)])
for name,part in tracks.items():
    print(f"{name:8s} rms {20*np.log10(np.mean(part**2)**.5):.1f} dB")
for name in ("bass","guitar","strings"):
    tracks[name] *= duck

melody = tracks["lead"]
melody *= .91
for delay,gain in ((3*tick,.169),(6*tick,.072)):
    echo(melody,melody.copy(),delay,gain)
room = np.zeros_like(melody)
send = .82*melody+tracks["strings"]+.43*tracks["kit"]+.65*tracks["bell"]+.3*tracks["guitar"]
equalize(send,[(0,-54),(180,-23),(530,0),(3100,-1),(8900,-38)])
for delay,gain in ((.021,.115),(.039,.092),(.071,.076),(.093,.068),(.113,.061),(.146,.052)):
    echo(room,send,delay,gain)
for delay,gain in ((.053,.56),(.079,.484),(.132,.36),(.237,.311),(.315,.222)):
    echo(room,room.copy(),delay,gain)
mix = sum(tracks.values()) + room
# Spread the high strings and the late reflections without shifting the bass.
equalize_side = ((0,-41),(100,-7),(350,2),(3300,3),(16000,2))
side = ((mix[:1]-mix[1:])*.5)
equalize(side,equalize_side)
mix = mix.mean(axis=0) + np.concatenate((side,-side))
mix = .729*np.tanh(mix*.925)
mix[:,-rate:] *= np.linspace(1,0,rate)**1.3
path = Path(__file__).resolve().parents[2]/"sounds"/"guardians"/"kraken-a.mp3"
path.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["ffmpeg","-loglevel","error","-y","-f","f32le","-ar",str(rate),
                "-ac","2","-i","-","-threads","1","-c:a","libmp3lame","-b:a","192k",
                "-metadata","title=The Sea Runs Red",str(path)],input=mix.T.astype("<f4").tobytes(),check=True)
