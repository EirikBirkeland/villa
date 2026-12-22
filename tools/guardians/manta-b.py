"""Render The Hungry Tide, an original score for Manta of the Abyss.

Run with Python 3, NumPy and ffmpeg. All times in the score are quarter notes.
"""
import os
import subprocess
from pathlib import Path

for variable in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[variable] = '1'
import numpy as np

rate = 44100
beat = 60 / 180
length = round(rate * 49.1)
tau = 2 * np.pi
rng = np.random.default_rng(5091)


def stereo():
    return np.zeros((length, 2), dtype=np.float32)


drums, rhythm, solo, hall, strings, bass = (stereo() for i in range(6))
ducking = np.ones(length, dtype=np.float32)


def ramp(x):
    return np.clip(x, 0, 1)


def add(bus, at, sound, gain, pan=0):
    first = round(at*beat*rate)
    count = min(len(sound), length - first)
    if count <= 0:
        return
    bus[first:first+count] += sound[:count, None] * (
        gain * np.sqrt([1-pan, 1+pan], dtype=np.float32))


def rolloff(y, width):
    w = np.hanning(width)
    return np.convolve(y, w / w.sum(), mode='same')


def v(note):
    return 440 * 2**((note-69)/12)


def play(bus, at, note, span, timbre, volume, pan=0, bend=0):
    """Vibrato comes in after the pick. Bend is the semitone offset at attack."""
    seconds = span * beat
    t = np.arange(round(seconds * rate)) / rate
    hz = v(note)
    phase = hz * t
    attack, release = .003, .018
    if timbre in ('blade', 'twin'):
        offset = rng.uniform(-.002, .002) + (.004 if timbre == 'twin' else 0)
        # A slide, then a delayed finger vibrato.
        pitch = (bend * np.exp(-t*46) + .13 * np.sin(tau*(5.7+offset*68)*t) *
                 ramp((t-.054)*9) + .047 * np.exp(-60*t))
        p = tau * hz * (1+offset) * np.cumsum(2**(pitch/12)) / rate
        string = (np.sin(p) + .34*np.sin(2*p+.38) + .48*np.sin(3*p-.47) +
                  .25*np.sin(4*p)*np.exp(-4*t) + .09*np.sin(6*p))
        grain = np.sin(p*1.004-.35)*.26 + rng.normal(0, .09, len(t))*np.exp(-t*112)
        string += .29*np.cos(p*5+.61) + .23*np.sin(p*6-.48)
        y = np.tanh((2.83 if timbre == 'blade' else 1.57)*string + grain)
        y = (rolloff(y, 13)-.15*rolloff(y,34)) * (.76 + .24*np.exp(-5*t))
    elif timbre == 'power':
        # Each take has its own tuning, pick position and slight beating
        # between the octave and the fifth. Clip the three strings together.
        p = tau*(phase*(1+.0048*pan+rng.uniform(-.002, .002))+.051*(1-np.exp(-67*t)))
        pick = rng.uniform(.18, .41)
        decay = 8.5 if span < .48 else 2.6
        y = np.zeros_like(t)
        for ratio, amplitude in [(1, 1), (1.498, .70), (2.004, .39)]:
            q = p * ratio + rng.uniform(-.1, .1)
            y += amplitude * sum(np.sin(q*h) * np.sin(h*pick) *
                                 np.exp(-t*(decay+h*.64)) / h**.66 for h in range(1, 17))
        grit = rolloff(rng.normal(0, .53, len(t)), 9)*np.exp(-t*80)
        drive = np.tanh(5.6*y+grit)
        drive = np.tanh(2.23*(drive-.57*rolloff(drive, 35)))
        y = rolloff(drive, 17) - .36*rolloff(drive, 51) - .57*rolloff(drive, 267)
        y *= np.exp(-decay*.35*t)
        attack, release = .0013, .014
    elif timbre == 'bass':
        p = tau*phase + .018*(1-np.exp(-73*t))
        y = .46*np.sin(p) + .66*np.tanh(1.66*np.sin(p) + .74*np.sin(2*p) +
                                       .44*np.sin(3*p) + .32*np.cos(5*p)*np.exp(-t*4))
        y *= .85+.15*np.exp(-15*t)
        release = .010
    elif timbre == 'harpsichord':
        pick = .51 + .14*np.sin(at)
        y = sum(np.sin(tau*phase*h*(1+.000054*h*h)) *
                np.exp(-(4.2+1.5*h)*t) * np.sin(h*pick) / (h**.68)
                for h in range(1, min(17, int(14200/hz))))
        y += .37*np.sin(tau*phase*.998)*np.exp(-t*9)
        attack = .0013
    elif timbre == 'bell':
        y = sum(np.sin(tau*phase*h)*np.exp(-d*t)*a for h, a, d in
                [(1, .7, 1.3), (1.005, .3, 2.35), (2.002, .42, 2.81),
                 (2.746, .3, 4.7), (4.08, .27, 6.9), (5.404, .14, 9)])
    elif timbre == 'choir':
        p = tau*phase+.04*np.sin(t*29)
        y = sum(np.sin(p*h*k) * gain for k in (.994, 1.004)
                for h, gain in [(1, .28), (2, .26), (3, .24), (6, .071)])
        attack, release = .18, .16
    else:
        # Three bows, each changing speed independently.
        y = np.zeros_like(t)
        for k in range(3):
            p = tau*phase*(1+(k-1)*.0048) + .21*np.sin(t*(29+k*2)+k+note)
            y += sum(np.sin(p*h)/h**.90 for h in range(1,9))*.34
        attack, release = min(.115, seconds*.18), min(.12, seconds*.22)
    y *= ramp(t/attack)*ramp((seconds-t)/release)
    add(bus, at, y, volume, pan)


def hit(at, name, volume=1, pan=0, pitch=0):
    seconds = dict(kick=.34, snare=.33, tom=.45, hat=.119, ride=.35,
                   crash=1.62, swell=1.44)[name]
    t = np.arange(round(seconds*rate))/rate
    noise = rng.normal(0, 1, len(t))
    if name == 'kick':
        # Beater, membrane, then the resonant shell.
        low = np.sin(tau*(51*t+2.64*(1-np.exp(-60*t))))
        y = (.54*low*np.exp(-t*12.5) + .19*noise*np.exp(-242*t) +
             .156*np.sin(tau*106*t)*np.exp(-28*t))
        start = round(at*beat*rate)
        ducking[start:start+len(t)] *= 1-.29*np.exp(-t*25)
    elif name == 'snare':
        wire = noise-rolloff(noise, 29)
        drum = np.sin(tau*(179*t+.61*(1-np.exp(-58*t))))+.47*np.sin(tau*344*t)
        y = (.31*drum*np.exp(-23*t) + (.275*rolloff(wire, 7)+.082*wire)*np.exp(-15*t)
             + .105*noise*np.exp(-95*t))
    elif name == 'tom':
        p = tau*(pitch*t+.61*(1-np.exp(-27*t)))
        y = (.4*np.sin(p)+.13*np.sin(p*1.56)+.091*noise*np.exp(-46*t))*np.exp(-10*t)
    else:
        fizz = noise-rolloff(noise, 9)
        y = .53*fizz + .59*(rolloff(noise, 5)-rolloff(noise, 17))
        y += .067*sum(np.sin(tau*t*f) for f in (3411, 4622, 5339, 6721, 8469))
        y *= np.exp(-t*dict(hat=47, ride=16, crash=3.5, swell=3.5)[name])
        y *= dict(hat=.099, ride=.084, crash=.15, swell=.17)[name]
        if name == 'swell':
            y = y[::-1]
    y *= ramp(t/.0008)*ramp((seconds-t)/.023)
    add(drums, at, y, volume*rng.uniform(.95, 1.04), pan)


# Bass, guitar root, three close upper voices. E# leads to F#.
chords = {
    'f': (30, 42, 57, 61, 66), 'D': (38, 38, 57, 62, 66),
    'b': (35, 35, 59, 62, 66), 'C': (37, 37, 56, 61, 65),
    'E': (40, 40, 56, 59, 64), 'A': (33, 45, 57, 61, 64),
    'G': (31, 43, 55, 59, 62), 's': (37, 37, 56, 61, 66),
    'g': (32, 44, 56, 59, 62), 'x': (37, 37, 59, 62, 65),
    'a': (33, 42, 57, 61, 66), 'd': (38, 38, 57, 61, 66)
}


def sustain(b, chord, beats, level=.05, choir=False):
    for j, note in enumerate(chords[chord][2:]):
        play(strings, b, note, beats+.18, 'bow', level, [-.48, .23, .64][j])
        if choir:
            play(strings, b, note-12, beats+.34, 'choir', level*.94, [.31, -.53, .13][j])


def power(b, chord, beats, level=1):
    for side in [-1, 1]:
        play(rhythm, b+(.02 if side == 1 else 0), chords[chord][1],
             beats, 'power', .19*level, side*.86)


def arpeggio(b, notes, step=.25, level=.107):
    for i, key in enumerate(notes):
        play(rhythm, b+i*step, key, 1.44, 'harpsichord',
             level*(1 if i%4 == 0 else .81), -.47+.07*(i%4))


def fill(at, count=8):
    for i in range(count):
        pos = at+i*.25
        if i < count//3:
            hit(pos, 'snare', .79+.16*(i%2), -.11)
        else:
            hit(pos, 'tom', .88, .5-i/count, 172-83*i/count)


# Introduction. A broken diminished seventh runs up over the dominant pedal.
for i, chord in enumerate('fxDC'):
    b = i*4
    sustain(b, chord, 4, .066, True)
    play(bass, b, [30, 37, 38, 37][i], 3.93, 'bass', .16)
    hit(b, 'kick')
    hit(b+2.5, 'kick', .75)
    phrase = [[54,61,69,73,78,73,69,61], [53,59,62,68,71,77,80,77],
              [54,57,62,69,74,69,78,74], [53,56,59,62,65,68,71,74]][i]
    arpeggio(b, phrase, .25, .146)
    arpeggio(b+2, [k+12 for k in phrase], .25, .13)
    if i > 0:
        power(b, chord, 1.19)
    if i >= 2:
        for n in (0, 3, 6, 9, 12):
            hit(b+n/4, 'tom', .85, .5-n/12, 101+n*4)
for pos, key in [(0, 85), (2.5, 78), (4, 77), (6.75, 85), (8, 86), (12, 89)]:
    play(solo, pos, key, 4, 'bell', .139, .25)
hit(0, 'crash', .79, -.43)
hit(2.5, 'swell', .77, .37)
hit(6.75, 'crash', 1, .48)
hit(11.65, 'swell', 1, -.42)
fill(14)
for n, key in enumerate([68,71,74,77]):
    play(solo, 15+n*.25, key, .245, 'blade', .125, .08)

# The melody is written in sixteenth notes, grouped into four-bar replies.
# A sharp rising fourth leaps back down, then out to a sixth.
theme = [
    [(0,73), (4,0), (6,78), (9,77), (10,78), (12,73), (14,81)],
    [(0,81), (5,80), (6,78), (8,74), (11,73), (12,71), (14,69)],
    [(0,71), (3,73), (4,74), (6,78), (10,76), (12,74), (14,71)],
    [(0,73), (6,68), (8,71), (9,73), (10,74), (11,77), (12,80), (14,77)],
    [(0,73), (4,0), (6,78), (9,77), (10,78), (12,73), (14,85)],
    [(0,83), (4,80), (7,76), (8,71), (10,76), (12,80), (14,83)],
    [(0,81), (3,80), (4,78), (6,74), (8,71), (10,66), (12,71), (14,74)],
    [(0,73), (4,77), (6,80), (8,85), (10,83), (11,81), (12,80), (14,77)]
]
answer = [
    [(0,78), (7,76), (8,78), (10,81), (12,85)],
    [(0,83), (7,80), (8,76), (12,80)],
    [(0,81), (9,80), (10,76), (12,73), (15,71)],
    [(0,69), (4,73), (7,76), (8,78), (11,76), (12,73), (14,69)],
    [(0,74), (3,73), (4,74), (7,76), (8,78), (12,81)],
    [(0,83), (4,81), (6,80), (8,76), (12,71), (14,76)],
    [(0,78), (4,80), (6,78), (8,74), (10,71), (12,68), (14,65)],
    [(0,68), (9,71), (10,73), (11,74), (12,77), (14,80)]
]
# A second player answers below, then joins the last refrain in parallel thirds.
harmony = [
    [69,0,73,73,73,69,78], [78,76,74,69,69,68,66],
    [66,69,71,74,73,71,66], [68,65,68,69,71,74,77,74],
    [69,0,73,73,73,69,81], [80,76,71,68,71,76,80],
    [78,76,74,69,66,62,66,71], [68,73,77,80,80,78,77,74]
]


def sing(b, line, second=None):
    for i, (start, key) in enumerate(line):
        if key == 0:
            continue
        stop = line[i+1][0] if i+1 < len(line) else 16
        at = b+start/4
        sustain_time = (stop-start)*.25
        strong = sustain_time >= .72
        slide = -1.5 if strong and (i == 0 or start == 6) else -.13
        play(solo, at, key, sustain_time+.034, 'blade',
             .168 if strong else .152, .095, slide)
        if second:
            play(solo, at+.019, second[i], sustain_time+.022, 'twin', .092, -.47, -.34)
        elif strong:
            play(strings, at, key-12, sustain_time+.17, 'bow', .071, .44)


def battle(bar, first, last, section):
    """The break changes from straight sixteenths to a half-time snare."""
    b = 16+4*bar
    if last != first:
        sustain(b, first, 2, .047)
        sustain(b+2, last, 2, .047)
    else:
        sustain(b, first, 4, .047 if section != 1 else .067, section == 1)
    if bar%4 == 0:
        hit(b, 'crash', 1.03, -.48 if bar%8 == 0 else .36)
    if section == 1:
        pattern = [(0,1.39), (6,.43), (8,.79), (12,.46), (14,.34)]
        kicks = [0,3,6,8,10,14]
    elif section == 2:
        pattern = [(0,1.92), (8,.94), (12,.86)]
        kicks = [0,2,3,6,8,11,12,14,15]
    else:
        pattern = [(0,.44),(2,.18),(3,.18),(4,.42),(6,.45),(8,.41),
                   (10,.18),(11,.18),(12,.4),(14,.18),(15,.18)]
        if bar%2:
            pattern = [(0,.67),(3,.41),(5,.18),(6,.38),(8,.42),(10,.37),
                       (12,.18),(13,.18),(14,.19),(15,.18)]
        kicks = [0,2,3,6,8,10,11,14,15] if bar%2 == 0 else [0,3,5,6,8,10,13,14,15]
        if section == 3 and bar%4 == 2:
            kicks = list(range(16))
    for step, duration in pattern:
        power(b+step/4, first if step<8 else last, duration, .93+.11*(step%4 == 0))
    if bar == 0:
        hit(b+1.5, 'crash', 1.25, .38)
        hit(b+1.5, 'tom', 1.12, .18, 94)
        power(b+1.5, first, .84, .93)
    for step in range(16):
        at = b+step/4
        chord = first if step<8 else last
        root, guitar, low, mid, high = chords[chord]
        if step%2 == 0:
            bass_note = root+(12 if step in (6,14) else 7 if step == 10 else 0)
            play(bass, at, bass_note, .49, 'bass', .213)
            if section == 1:
                if step%4 == 0:
                    hit(at, 'ride', 1, .43)
            else:
                hit(at, 'ride' if step%4 == 0 else 'hat',
                    1 if step%4 == 0 else .84, .42)
        if step in kicks:
            hit(at, 'kick', 1 if step%4 == 0 else .86)
        if step in ([8] if section == 1 else [4,12]):
            hit(at, 'snare', 1, -.08)
        if section != 2 and (step%2 == 0 or section in (1,3)):
            arpeggio(at, [(guitar+12,low,mid,high,low,mid,high+12,mid)[step%8]
                           + (12 if section == 1 else 0)], .25, .086)
    if bar%4 == 3:
        fill(b+(2.5 if bar%8 == 7 else 3), 6 if bar%8 == 7 else 4)


changes = ['f','D','b','C','f','E','Db','C', 'D','E','A','a','D','E','bg','C',
           'f','Db','g','sC','f','D','b','C','f','E','Db','C']
for i, chord in enumerate(changes):
    battle(i, chord[0], chord[-1], 0 if i<8 else 1 if i<16 else 2 if i<20 else 3)
    b = 16+i*4
    if i < 8:
        sing(b, theme[i])
    elif i < 16:
        sing(b, answer[i-8])
        for offset, key in enumerate([(69,73),(68,71),(64,69),(69,73),
                                      (66,69),(68,71),(71,68),(65,68)][i-8]):
            play(solo, b+2*offset, key, 2.02, 'twin', .065, -.53, -.14)
    elif i >= 20:
        sing(b, theme[i-20], harmony[i-20])

# The solo moves through F# minor, D, B minor and the leading-tone
# diminished seventh. Each group is a beat of sextuplets.
runs = [
    [66,69,73,78,81,85], [90,85,81,78,73,69],
    [68,69,73,76,80,81], [85,81,80,76,73,68],
    [66,69,74,78,81,86], [90,86,85,81,78,74],
    [71,74,78,83,86,90], [86,83,78,74,71,66],
    [65,68,71,74,77,80], [83,80,77,74,71,68],
    [71,74,77,80,83,86], [89,86,83,80,77,74],
    [68,73,78,80,85,90], [92,90,85,80,78,73]
]
for i, group in enumerate(runs):
    for j, key in enumerate(group):
        at = 80+i+j/6
        play(solo, at, key, .179, 'blade', .175 if j == 0 else .141, .11)
        if not j%2:
            play(rhythm, at, key-12, .68, 'harpsichord', .116, -.55)
sing(92, [(8,89), (12,85), (14,80), (15,77)])
hit(94, 'crash', .88, .43)
hit(91.68, 'swell', .69, -.46)

# As the ray descends, the five-note hook breaks into falling fragments.
for i, (chord, notes) in enumerate([
    ('f', [90,85,81,78]), ('E', [88,83,80,76]),
    ('D', [86,81,78,74]), ('b', [83,78,74,71]),
    ('x', [80,77,74,71]), ('C', [77,73,68,65])
]):
    at = 128+2*i
    hit(at, 'kick', 1.06)
    hit(at, 'tom', .79, i*.17-.41, 154-i*11)
    power(at, chord, 1.4)
    sustain(at, chord, 1.49 if i == 5 else 2, .055, True)
    play(bass, at, chords[chord][0], 1.39 if i == 5 else 1.79, 'bass', .245)
    play(solo, at, notes[0], 1.36 if i == 5 else 1.77, 'blade', .143, .18, -.7)
    arpeggio(at, notes+[(k-12) for k in (notes[:2] if i == 5 else notes)], .25, .12)
    if i == 0:
        hit(at, 'crash', .94, -.57)
    if i == 5:
        hit(at+.75, 'snare', .72)
        hit(at+1, 'snare', .81)
        hit(at+1.25, 'tom', .88, .26, 102)
hit(139.5, 'kick', 1.1)
hit(139.5, 'crash', 1.07, .49)
sustain(139.5, 'f', 3.05, .079, True)
power(139.5, 'f', 2.42, 1.21)
play(bass, 139.5, 30, 3.45, 'bass', .21)
for j, key in enumerate([42, 49, 54, 61, 69, 78]):
    play(solo, 139.5+.047*j, key, 7.5, 'bell', .133, -.27+.12*j)

drums *= .87
bass *= .79
strings *= 1.11

# The guitar delay alternates sides. Short early reflections lead into the
# darker diffuse tail. Keep the kick and low strings out of the reverb send.
for delay, amount in [(.75, .197), (1.5, .108), (2.25, .061)]:
    n = round(rate*beat*delay)
    hall[n:] += solo[:-n, ::-1]*amount
room = .41*solo + .50*strings + .12*rhythm + .089*drums
n = 1 << int(np.ceil(np.log2(length+2*rate)))
for ch in range(2):
    t = np.arange(int(rate*1.92))/rate
    impulse = rolloff(rng.normal(size=len(t)), 11)*np.exp(-t*3.41)*ramp((t-.029)*35)
    impulse *= .23/np.linalg.norm(impulse)
    for sec, amp in [(.027,.18), (.052,.16), (.089,.115)]:
        impulse[int((sec+ch*.009)*rate)] += amp
    hall[:,ch] += np.fft.irfft(np.fft.rfft(impulse,n)*np.fft.rfft(room[:,ch],n),n)[:length]
mix = drums + rhythm + solo + strings + bass*ducking[:, None] + hall
# A linked gain envelope preserves stereo position through the drum fills.
frame = 441
level = np.sqrt(np.mean(mix.reshape(-1, frame, 2)**2, axis=(1,2)))
level = np.interp(np.arange(length)/frame, np.arange(len(level)), rolloff(level, 31))
mix *= np.minimum(1.12, (.222/np.maximum(level,.0001))**.48)[:, None]
# Hold back during the prelude and the half-time reply. The full brass
# and second guitar have their strongest attack at the last return.
beats = np.arange(length)/(rate*beat)
dynamics = np.interp(beats,
    [0, 6.75, 14, 16, 17.5, 47, 48, 70, 80, 94, 96, 126, 129, 139.5, 146],
    [.73, .82, .87, .92, 1.04, .95, .86, .91, .97, 1.05, 1.09, 1.04, .88, 1.03, .94])
mix = .78*np.tanh(mix*.92*dynamics[:,None])
mix[-rate:] *= ramp((np.arange(rate)[::-1]/rate)*1.1)[:, None]
out = Path(__file__).resolve().parents[2] / 'sounds' / 'guardians' / 'manta-b.mp3'
out.parent.mkdir(exist_ok=True, parents=True)
subprocess.run(['ffmpeg','-threads','1','-loglevel','error','-y','-f','f32le',
                '-ar',str(rate),'-ac','2','-i','pipe:0','-c:a','libmp3lame',
                '-b:a','192k','-metadata','title=The Hungry Tide', str(out)],
               input=mix.astype('<f4').tobytes(), check=True)
print(f'{out.name}   peak {np.abs(mix).max():.3f}   RMS {np.mean(mix**2)**.5:.3f}')
