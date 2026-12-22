"""Render Toccata of the Tempest. Requires NumPy and ffmpeg, with no samples."""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
quarter = 60 / 164
length = round(49.1 * rate)
rng = np.random.default_rng(310917)
tau = np.pi * 2
mix = np.zeros((length, 2), np.float32)
solo = np.zeros_like(mix)
room = np.zeros_like(mix)
target = Path(__file__).resolve().parents[2] / 'sounds/guardians/roc-b.mp3'


def midi(note):
    if isinstance(note, str):
        return 12 * (1 + int(note[-1])) + 'C D EF G A B'.index(note[0]) + ('#' in note)
    return note


def axis(seconds, oversample=1):
    return np.arange(round(seconds * rate) * oversample) / (rate * oversample)


def eq(x, frequencies, levels):
    """Shape the spectrum, allowing space after the sound for the filter tail."""
    n = 1 << (len(x) + 1024).bit_length()
    tone = np.interp(np.fft.rfftfreq(n, 1/rate), frequencies, levels)
    return np.fft.irfft(np.fft.rfft(x, n) * tone, n)[:len(x)]


def play(at, wave, gain, pan=0, send=.13, bus=mix):
    start = max(0, round(at * quarter * rate))
    w = wave[:length-start] * gain
    stereo = (w[:, None] * np.sqrt([1-pan, 1+pan])).astype(np.float32)
    bus[start:start+len(w)] += stereo
    if send:
        room[start:start+len(w)] += stereo * send


def fade(t, attack, release):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def strings(at, beats, note, level, pan, broad=True):
    t = axis(beats * quarter + (.14 if broad else .056))
    f = 440 * 2**((midi(note)-69) / 12)
    wave = np.zeros_like(t)
    for detune in (-.006, .0007, .0052):
        phase = tau * f * t * (1 + detune + rng.uniform(-.0016, .0016)) + rng.uniform(-np.pi, np.pi)
        phase += .21 * np.sin(tau * rng.uniform(5, 6.5) * t) * np.minimum(1, 8*t)
        for i in range(1, 11):
            wave += np.sin(phase * i) / i**1.035
    envelope = fade(t, .038 if broad else .014, .148 if broad else .059)
    bow = .88 + .13 * np.sin(tau * 1.75 * t) if broad else np.exp(-t * 8.2)
    play(at, .53 * wave * envelope * bow, level, pan, .28)


def pipe(at, beats, note, level, pan, accent=False):
    """Two organ manuals, doubling the brighter attacks with a plucked string."""
    t = axis(quarter * beats + .059)
    x = t * tau * 440 * 2**((midi(note)-69)/12)
    tone = np.sin(x) + .44*np.sin(2.002*x) + .38*np.sin(3.001*x) + .19*np.sin(4.009*x)
    tone += .17*np.sin(.5*x) + .13*np.sin(6.001*x) + .077*np.sin(8.005*x)
    if accent:
        for i in range(1, 12):
            tone += .65 * np.cos(x * (i+.00006*i*i)) * np.exp(-t*(4 + i*2)) / i**.56
    play(at, tone * fade(t, .0025, .061), level, pan, .39)


def guitar(at, beats, note, level, pan, palm=False):
    """Pluck root and fifth through one overdriven amp per side. Saturate at
    double rate, then attenuate the low rumble and fizz above the cabinet."""
    t = axis(beats * quarter + .032, 2)
    f = 440 * 2**((midi(note)-69)/12) * (1 + pan*.004)
    phase = tau*f*t + .123*(1-np.exp(-89*t))
    x = np.zeros_like(t)
    for string, intensity in ((1, 1), (1.498+pan*.003, .75), (2.005, .374)):
        for i in range(1, 9):
            partial = np.sin(i*phase*string*(1+.000058*i*i) + .22*string)
            x += intensity * partial * np.sin(1.17*i) * np.exp(-(1.45 + i*1.1)*t) / i**.87
    pick = rng.normal(size=len(t)) * np.exp(-t*249)
    envelope = np.exp(-t * (11 if palm else .73))
    x = np.tanh(4.3*x*envelope + .41*pick) + .121*x
    x = (x[::2] + x[1::2]) * .5
    y = eq(x, [0,50,130,300,690,1400,2320,3210,4620,5740,7100],
              [0,.1,.89,1,.61,1.38,1.21,1.17,.62,.163,.003])
    y *= fade(t[::2], .002, .038) * (envelope[::2]**.47)
    play(at, y, level, pan, .053)


def bass(at, beats, note, level):
    t = axis(quarter*beats+.023)
    f = 440 * 2**((midi(note)-69)/12)
    x = tau*f*t + .075*(1-np.exp(-55*t))
    pluck = np.sin(x) + .34*np.sin(2*x) + .218*np.sin(3*x) + .198*np.sin(5*x)*np.exp(-9*t)
    wave = np.tanh(1.57*pluck) + .21*np.sin(x)
    play(at, wave * fade(t,.002,.027) * np.exp(-1.07*t), level, send=.02)


def lead(at, beats, note, level, pan=.063, bend=0):
    """Singing electric lead. Vibrato grows under the longer notes."""
    t = axis(quarter * beats + .038)
    f = 440 * 2**((midi(note)-69)/12)
    depth = .0064 * np.clip((t-.066)*6,0,1)
    portamento = 2**(-bend*np.exp(-36*t)/12)
    vibrato = depth * np.sin(tau * 5.95 * t)
    phase = np.cumsum((portamento + vibrato)*f*tau/rate)
    pick = .29*np.cos(phase*4) * np.exp(-t*29)
    strings = np.sin(phase) + .46*np.sin(2*phase+.37) + .31*np.sin(3*phase+.143)
    strings += .21*np.sin(4*phase+.354) + .103*np.sin(5*phase) + .087*np.sin(7*phase)
    tone = np.tanh(2.89*strings + pick) + .126*np.sin(.997*phase+.41)
    tone += .172*np.sin(2.003*phase) + .097*np.sin(1.003*phase)
    y = eq(tone, [0,300,780,1610,2500,3600,5550,8100], [.25,.88,.91,1.16,1.28,.92,.34,.003])
    y *= fade(t,.003,.046) * (.79+.27*np.exp(-6*t))
    play(at, y, level, pan, .17, solo)


def drum(at, kind, level=1, pan=0, pitch=160):
    if kind == 'kick':
        t = axis(.34)
        y = np.sin(tau*(52*t + 2.41*(1-np.exp(-52*t)))) * np.exp(-13.1*t)
        y += .24 * rng.normal(size=len(t)) * np.exp(-323*t)
        play(at, y * fade(t,.0006,.03), .519*level, send=.048)
    elif kind in ('snare', 'tom'):
        t = axis(.439)
        snare = kind == 'snare'
        phase = tau * (pitch*t + .9*(1-np.exp(-61*t)))
        shell = np.sin(phase) + .28*np.sin(1.653*phase) + .118*np.sin(2.45*phase)
        noise = eq(rng.normal(size=len(t)), [0,404,910,2014,5108,9800,14500],
                   [0,.16,.7,1,.74,.56,.135])
        y = .91*shell*np.exp(-t*(18 if snare else 10))
        y += (1.41 if snare else .41)*noise*np.exp(-t*(16.7 if snare else 32))
        y += .4*np.sin(tau*t*1850)*np.exp(-223*t)
        play(at,np.tanh(y) * fade(t,.0008,.03),.32*level,pan,.29)
    else:
        decay = {'ride':7.2,'hat':41,'open':14,'crash':2.97,'riser':1.91}[kind]
        t = axis(4.6/decay)
        ring = sum(np.sin(tau*t*f) for f in [3317,4361,6370,7896,9057,11102,13296])
        noise = eq(rng.normal(size=len(t)), [0,680,1800,4100,6750,8700,13300,17600,20000],
                   [0,0,.086,.42,.82,1,.67,.19,0])
        y = (noise + (.106 if kind == 'ride' else .036)*ring*np.exp(-t*3)) * np.exp(-decay*t)
        y *= fade(t,.0012,.018)
        if kind == 'riser':
            y = y[::-1]
            at -= t[-1]/quarter
        play(at, y, level*.145, pan, .32)


def thunder(at, level):
    t = axis(3.21)
    for pan in (-.76,.76):
        rumble = eq(rng.normal(size=len(t)), [0,35,67,115,312,1150,7100], [0,4,11,4,.82,.17,0])
        envelope = np.exp(-1.7*t) * (.73+.23*np.sin(17*t+pan)+.19*np.sin(28.9*t))
        crack = rng.normal(size=len(t))*.32*np.exp(-26*t)
        y = fade(t,.002,.14) * (rumble*envelope+crack)
        play(at, y, level, pan, .34)


# Bass, three sustained voices and the leading voice for each change.
chords = {
    'Bm':    ('B1',  'F#3', 'B3',  'D4',  'F#4'),
    'Bm/F#': ('F#1', 'B3',  'D4',  'F#4', 'B4'),
    'Em/B':  ('B1',  'G3',  'B3',  'E4',  'G4'),
    'A':     ('A1',  'E3',  'A3',  'C#4', 'E4'),
    'D':     ('D2',  'F#3', 'A3',  'D4',  'F#4'),
    'D/F#':  ('F#1', 'A3',  'D4',  'F#4', 'A4'),
    'G':     ('G1',  'D3',  'G3',  'B3',  'D4'),
    'Em':    ('E2',  'G3',  'B3',  'E4',  'G4'),
    'E7':    ('E2',  'G#3', 'B3',  'D4',  'E4'),
    'C#dim': ('C#2', 'G3',  'B3',  'C#4', 'E4'),
    'F#sus': ('F#1', 'F#3', 'B3',  'C#4', 'F#4'),
    'F#7':   ('F#1', 'F#3', 'A#3', 'C#4', 'E4'),
}
changes = [
    'Bm', 'Bm/F#', 'Em/B', 'F#7',
    'Bm', 'A', 'D', 'F#7', 'G', 'Em', 'Bm/F#', 'F#7',
    'Bm', 'E7', 'A', 'D', 'G', 'C#dim', 'F#sus', 'F#7',
    'G', 'D/F#', 'Em', 'F#7',
    'Bm', 'A', 'D', 'F#7', 'G', 'Em', 'C#dim', 'F#7'
]


def rhythm(at, duration, root, gain, palm, power=None):
    bass(at, duration, root, gain*.191)
    for side in [-.83,.83]:
        guitar(at + .012 + side*.009, duration, power or root+12, gain*.133, side, palm)


def roll(bar):
    for i in range(8):
        kind = 'snare' if i < 3 else 'tom'
        drum(4*bar + 2 + i/4, kind, .69+.051*i, -.29+.08*i, [189,191,185,158,139,122,105,87][i])


for bar, name in enumerate(changes):
    root, low, mid, high, top = map(midi, chords[name])
    start = bar*4
    beats = 2 if bar == 31 else 4
    quiet = 20 <= bar < 24
    power = {'Bm/F#':47, 'Em/B':40, 'C#dim':40, 'D/F#':50}.get(name)
    for pan, note in [(-.65,low),(.48,mid),(-.17,high),(.7,top)]:
        strings(start, beats-.08, note, .046 if quiet else .032, pan)
    if bar in (0,2,4,8,12,16,20,24,28,30):
        drum(start,'crash',1 if bar != 20 else .45,-.44 if bar % 8 else .45)
    if bar < 4:
        # Suspended opening. Contrapuntal organ pedal under the violin climb.
        for n in (low-12,mid,high):
            pipe(start, 3.85, n, .039, .42)
        for i in ([0, 6, 10] if bar == 0 else [0,3,6,10,12,14]):
            drum(start+i/4,'kick',.9 if i%4 == 0 else .7)
            if bar >= 2:
                rhythm(start+i/4, .39, root, .92, True, power)
            else:
                bass(start+i/4, .68, root, .173)
        if bar == 1:
            drum(start+2,'snare',.96,.08,197)
        if bar >= 2:
            drum(start+1,'snare',.93,-.02,192)
            if bar == 2:
                drum(start+3,'snare',1,-.1,191)
            else:
                roll(bar)
        continue
    if quiet:
        # A sudden half-time passage lets the high violin answer the guitar.
        rhythm(start,1.59,root,.86,False,power)
        bass(start+2, 1.33, root+12, .146)
        drum(start,'kick')
        drum(start+1.5,'kick',.68)
        drum(start+2,'snare',.81,-.1,171)
        for i in range(8):
            drum(start+i/2,'ride',.37 if not i%2 else .21,.42)
            x = (low,mid,high,top,mid+12,top,high,mid)[i]
            pipe(start+i/2,.58,x+12,.044,-.36,True)
        if bar == 23:
            roll(bar)
        continue

    fill = bar in (7,11,15,19,27,30)
    # Four groups of three strokes in a bar, varying the gallop and the accents.
    rhythm_steps = [0,2,3,4,6,7,8,10,11,12,14,15]
    if 12 <= bar < 16 or bar in (5,9,25,29):
        rhythm_steps = [0,2,4,5,6,8,10,12,13,14]
    if bar in (11,19,30):
        rhythm_steps = [0,2,3,4,6,7,8,11,14]
    if bar == 31:
        rhythm_steps = [0,3,6]
    for i in rhythm_steps:
        strong = i%4 == 0
        long = (i == 0 and bar in (4,8,12,16,24,28)) or bar == 31
        width = .56 if long else .401 if strong else .202
        rhythm(start+i/4, width, root, 1.09 if strong else .805, not long, power)
    kicks = ([0,2,3,6,8,10,11,14], [0,3,6,7,8,10,14,15], [0,3,4,6,8,11,14])[bar%3]
    if bar == 31:
        kicks = [0,3,6]
    for i in kicks:
        drum(start+i/4,'kick',1 if not i%4 else .82)
    for i in range(2*beats):
        if fill and i > 5:
            continue
        kind = 'ride' if 12 <= bar < 20 else ('open' if i in (2,6,7) else 'hat')
        drum(start+i/2,kind,.72 if not i%2 else .465,.52)
    drum(start+1,'snare',1.06,-.113,191)
    if fill:
        roll(bar)
    elif bar != 31:
        drum(start+3,'snare',.99,-.084,187)
        if bar in (6,13,18,26):
            drum(start+3.75,'snare',.37,.036,201)
    if bar < 12 or bar >= 24:
        for i in range(4*beats):
            x = (low,high,mid,top,high,mid,high,top)[i%8]
            pipe(start+i/4,.23,x+12,.032 if i%2 else .045,-.43,True)
    else:
        for i in (0,1.5,2.5,3.5):
            strings(start+i,.36,low+12,.069,-.27,False)
            strings(start+i,.36,high+12,.053,.63,False)


def run(bar, notes, kind='pipe', level=.11):
    line = notes.split()
    assert len(line) == 16
    for i, note in enumerate(line):
        gain = level * (1.08 if i%4 == 0 else .91)
        if kind == 'pipe':
            pipe(4*bar+i/4, .23, note, gain, -.14, True)
        else:
            lead(4*bar+i/4, .248, note, gain, .11, .4 if i%8 == 0 else 0)


for i, line in enumerate([
    'B5 F#5 D5 F#5 B4 F#5 D5 F#5 B5 F#5 D5 F#5 B4 C#5 D5 E5',
    'F#5 D5 B4 D5 F#4 D5 B4 D5 F#5 G5 F#5 E5 D5 C#5 B4 A4',
    'G4 B4 E5 G5 B5 G5 E5 B4 A4 C#5 E5 A5 C#6 A5 E5 C#5',
    'A#4 C#5 E5 G5 A#5 G5 E5 C#5 A#4 C#5 E5 C#5 G4 E4 F#4 A#4',
]):
    run(i, line, level=.107)
for at, note in [(0,'B3'),(4,'D4'),(8,'E4'),(10,'G4'),(12,'F#4')]:
    strings(at, 3.72 if at < 8 else 1.8, note, .079, -.59)


def phrase(bar, text, level=.17, voice='lead', pan=.081):
    """Lengths are sixteenths. A trailing plus marks a bent attack."""
    at = 0
    for token in text.split():
        name, duration = token.split('/')
        span = int(duration)
        if name != '-':
            note = midi(name.rstrip('+'))
            velocity = level * (1 if span >= 3 else .913)
            pos = 4*bar + at/4
            if voice == 'lead':
                lead(pos, span*.25-.017, note, velocity, pan, 1.44 if '+' in name else 0)
            else:
                strings(pos, span*.25-.026, note, velocity, pan)
        at += span
    assert at == 16, (bar,text,at)


theme = [
    'B4/3 F#5+/5 G5/2 F#5/2 D5/2 B4/2',
    'C#5/5 A4/1 B4/1 C#5/1 E5/4 C#5/2 E5/2',
    'F#5+/3 A5/5 F#5/2 E5/2 D5/4',
    'E5/3 C#5/3 A#4/2 F#4/2 A#4/2 C#5/2 E5/2',
    'D5/3 G5+/5 A5/2 G5/2 F#5/2 D5/2',
    'E5/3 F#5/1 G5/2 B5+/4 A5/2 G5/4',
    'F#5/6 D5/2 B4/3 C#5/1 D5/2 E5/2',
    'F#5/3 E5/1 C#5/2 A#4/2 F#4/2 A#4/2 C#5/2 E5/2',
]
for bar, line in enumerate(theme, 4):
    phrase(bar,line)
for i, line in enumerate([
    'D4/8 F#4/4 D4/4',
    'E4/8 C#4/4 A3/4',
    'A4/6 F#4/2 D4/8',
    'F#4/4 E4/4 C#4/4 A#3/4',
    'B3/8 D4/4 G4/4',
    'B4/8 G4/4 B4/4',
    'A4/6 F#4/2 D4/4 B3/4',
    'C#4/4 E4/4 F#4/8',
]):
    phrase(4+i,line,.068,'strings',.57)

# Four bars on the organ, answered an octave up by the guitar.
for i, line in enumerate([
    'B4 D5 F#5 D5 B5 F#5 D5 F#5 B4 C#5 D5 B4 F#4 G4 A4 B4',
    'G#4 B4 D5 E5 G#5 E5 D5 B4 E4 G#4 B4 E5 D5 C#5 B4 G#4',
    'A4 C#5 E5 C#5 A5 E5 C#5 E5 A4 B4 C#5 A4 E4 F#4 G#4 A4',
    'F#4 A4 D5 F#5 A5 F#5 D5 A4 D4 F#4 A4 D5 C#5 B4 A4 F#4',
]):
    run(12+i,line,level=.134)
for i, line in enumerate([
    'B4 D5 G5 D5 B5 G5 D5 B4 G4 B4 D5 G5 A5 G5 F#5 E5',
    'G5 E5 C#5 B4 C#5 E5 G5 E5 C#5 B4 G4 E4 G4 B4 C#5 E5',
]):
    run(16+i,line,'guitar',.177)
phrase(18, 'F#5+/6 B5/2 A5/2 G5/2 F#5/2 E5/2')
run(19,'A#4 C#5 E5 G5 A#5 G5 E5 C#5 A#4 G4 E4 C#4 E4 G4 A#4 C#5','guitar',.17)
for i, line in enumerate([
    'B4/7 A4/1 F#4/8','G#4/6 B4/2 D5/8','C#5/8 E5/6 D5/2','D5/6 A4/2 F#4/8',
    'G4/8 B4/8','E5/6 C#5/2 B4/4 G4/4','F#4/8 B4/8','A#4/6 C#5/2 E5/8'
]):
    phrase(12+i,line,.089,'strings',.4)

# Open string quartet over a half-time pulse, before the full return.
for i, line in enumerate([
    'B5/10 A5/2 G5/4','A5/6 F#5/2 D5/6 E5/2','G5/6 E5/2 B4/4 E5/4','G5/4 F#5/5 E5/1 C#5/2 A#4/4'
]):
    phrase(20+i,line,.104,'strings',-.18)
for i, line in enumerate([
    'D5+/6 B4/2 D5/8','C#5/4 D5/6 A4/2 F#4/4','G4/4 B4/6 D5/2 E5/4','F#5+/6 E5/2 C#5/2 A#4/2 F#4/2 A#4/2'
]):
    phrase(20+i,line,.121,'lead',.41)
for i, line in enumerate(theme[:6]):
    phrase(24+i,line,.174)
for i, line in enumerate([
    'F#4/3 D5/5 E5/2 D5/2 B4/2 F#4/2',
    'A4/5 E4/1 F#4/1 A4/1 C#5/4 A4/2 C#5/2',
    'D5/3 F#5/5 D5/2 C#5/2 A4/4',
    'C#5/3 A#4/3 F#4/2 C#4/2 F#4/2 A#4/2 C#5/2',
    'B4/3 D5/5 F#5/2 E5/2 D5/2 B4/2',
    'B4/3 D5/1 E5/2 G5/4 F#5/2 E5/4'
]):
    phrase(24+i,line,.083,'lead',-.41)
run(30,'B5 A5 G5 F#5 E5 D5 C#5 B4 G5 E5 C#5 B4 G4 E4 C#4 G4','guitar',.176)
phrase(31,'A#4/3 C#5/3 A#5/2 B5+/8',.185)
for i, note in enumerate(('B1','F#2','B2','D#3','F#3','B3','D#4','F#4','B4','D#5')):
    pipe(126+i*.022,4.85,note,.056 if i>2 else .039,-.56+i*.125,True)
    if i>3:
        strings(126,4.21,note,.042,.54-i*.119)
rhythm(126,2.73,35,1.22,False)
drum(126,'kick',1.16)
drum(126,'crash',1.1,.42)
for at in [16,48,96,126]:
    drum(at,'riser',.64,.59)
thunder(0,.246)
thunder(16,.158)
thunder(96,.161)
thunder(126,.187)

# Ping pong delay on the solo, then stereo hall reflections. Add the long
# diffuse tail in blocks to keep memory consumption low on the build host.
for beats, level in [(.75,.246),(1.5,.096),(2.25,.041)]:
    delay = round(rate*quarter*beats)
    mix[delay:] += solo[:-delay,::-1] * level
mix += solo
for delay, level in [(.031,.21),(.047,.17),(.087,.153),(.122,.085)]:
    samples = round(delay*rate)
    mix[samples:] += room[:-samples,::-1] * level

block = 65536
for channel in range(2):
    t = axis(1.45)
    scatter = eq(rng.normal(size=len(t)),[0,157,1737,5370,11500],[0,1,.95,.35,0])
    impulse = scatter * np.exp(-t*4.2) * np.clip((t-.024)/.056,0,1)
    impulse = np.fft.rfft(impulse * (.68 / np.linalg.norm(impulse)),2*block)
    for start in range(0,length,block):
        wave = np.fft.rfft(room[start:start+block,channel],2*block)
        echo = np.fft.irfft(wave*impulse)
        mix[start:start+2*block,channel] += echo[:length-start]

mix *= np.minimum(1,np.arange(length-1,-1,-1)[:,None]/(rate*1.18))
mix = .79 * np.tanh(.733 * mix)
for start, end in [(0,4),(4,12),(12,20),(20,24),(24,30),(30,32)]:
    sound = mix[round(start*4*quarter*rate):round(end*4*quarter*rate)]
    print(f'Bars {start+1}-{end}: {10*np.log10(np.mean(sound**2)):.1f} dB RMS')
target.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '2',
                '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '192k', '-threads', '1', str(target)],
               input=mix.astype('<f4').tobytes(), check=True)
