"""One Night to Bloom. Render the dancer's score from the Villa directory."""

import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
beat = 60 / 164
samples = round(49.1 * rate)
tau = 2 * np.pi
rng = np.random.default_rng(2814)
lead, rhythm, pit, kit, low, bells = [np.zeros((samples, 2), np.float32) for _ in range(6)]
sin, exp = np.sin, np.exp


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def seconds(duration):
    return np.arange(round(rate * duration)) / rate


def mix(stem, pos, tone, gain, pan=0, attack=.002, release=.012):
    start = round(pos * beat * rate)
    length = min(len(tone), samples-start)
    if length <= 0:
        return
    env = np.ones(length)
    for n, edge in ((attack, env), (release, env[::-1])):
        count = min(length, round(n * rate))
        edge[:count] *= np.linspace(0, 1, count) ** 1.4
    stem[start:start+length] += (tone[:length] * env * gain)[:, None] * np.sqrt([1-pan, 1+pan])


def bell(pos, note, amp=.135, pan=.32):
    t = seconds(2.95)
    p = tau * hz(note) * t
    y = 0
    for h, level, decay in ((1., 1., 1.95), (2.002, .46, 2.9), (2.699, .25, 4.8),
                            (4.032, .11, 6.1), (5.43, .13, 8.9), (7.98, .05, 12)):
        if h*hz(note) < rate*.46:
            y += level * sin(p*h) * exp(-t*decay)
    y += .35 * sin(p*1.0048) * exp(-t*3.1)
    mix(bells, pos, y, amp, pan, .0014, .15)


def harp(pos, note, amp, pan):
    t = seconds(.56)
    p = t * tau * hz(note)
    y = sum(sin(p*h*(1+.000054*h*h))*exp(-t*(5.4+1.3*h))/h**.69 for h in range(1, 10))
    y += .54*sin(p*.9966)*exp(-t*7.4)
    mix(bells, pos, y, amp, pan, .0014)


def strings(pos, note, dur, amp, pan):
    t = seconds(beat*dur+.162)
    f = hz(note)
    y = 0
    for drift in [-.004, .0032]:
        phase = rng.uniform(0, tau)
        p = (t*f*(1+drift) + .035*sin(t*tau*rng.uniform(4.7, 5.6)+phase))*tau
        for h in range(1, min(16, int(14800/f))):
            # Resonant body of the violins and violas.
            level = (.84 + .58*exp(-((h*f-1070)/249)**2) + .37*exp(-((h*f-2460)/477)**2))
            y += sin(h*p+phase) * level / h**.91
    y *= .48 * (.91 - .09*np.cos(t*tau/(dur*beat)))
    mix(pit, pos, y, amp, pan, min(.142,dur*.046), 1.232 if dur > 6 else .192)


def solo(pos, note, dur, amp=.186, pan=.07, slide=0):
    # Sustain with a late vibrato. Short runs are picked with a closed hand.
    t = seconds(beat*dur+.02)
    f = hz(note)
    vibrato = sin(tau*5.85*t) * np.clip((t-.069)*4.8,0,1)
    semitones = vibrato*.193 + slide*exp(-t*28) + .128*exp(-t*77)
    p = tau * np.cumsum(f*2**(semitones/12) / rate)
    y = sin(p) + .39*sin(2*p+.7) + .32*sin(3*p+.3) + .19*sin(4*p-.5)
    # A second, quieter string feeds back through the pickup on bends.
    y += (.186+.129*exp(-t*9.1))*sin(p*.502+.26)
    y = np.tanh((2.44+.62*exp(-t*18))*y) + .178*sin(p*1.005)
    y += .38*rng.standard_normal(len(t))*exp(-t*183)
    y *= .73 + .31*exp(-t*3.4)
    mix(lead, pos, y, amp, pan, .004, min(.061, .07*dur))


def power(pos, note, dur, amp, muted=False):
    for side in [-1, 1]:
        t = seconds(beat*dur)
        p = tau * hz(note) * (t*(1+.0028*side) + .00085*(1-exp(-t*37)))
        y = 0
        for k, vol in ((1, 1.), (1.4983, .78), (2.005, .59)):
            # Different initial phases and pick positions in the two takes.
            phase = k*p + rng.uniform(-.33,.33)
            y += vol*(sin(phase)+.421*sin(phase*2+.4)+.25*sin(phase*4)+.18*sin(phase*7-.48))
        y += .19*rng.standard_normal(len(t))*exp(-t*125)
        y = np.tanh(2.62*y) * exp(-t*(6.74 if muted else .99))
        mix(rhythm, pos+.008*(side+1), y, amp, .858*side, .002, .024)


def bass(pos, note, dur, amp):
    t = seconds(beat*dur)
    p = hz(note)*tau*(t+.00074*(1-exp(-60*t)))
    y = np.tanh(1.41*sin(p)+.95*sin(2*p+.22)+.41*sin(3*p)+.247*sin(6*p)*exp(-t*12))
    mix(low, pos, y*exp(-t*1.16), amp, 0, .003, .021)


def noise(t):
    return rng.standard_normal(len(t))


def kick(pos, amp=.49):
    t = seconds(.341)
    p = tau*(50*t+2.49*(1-exp(-39*t))+.379*(1-exp(-132*t)))
    y = (sin(p) + .21*sin(2*p))*exp(-t*13.4) + .239*noise(t)*exp(-t*310)
    mix(kit, pos, y, amp, 0, .00048)


def snare(pos, amp=.319):
    t = seconds(.378)
    p = tau*(185*t+.99*(1-exp(-79*t)))
    wire = noise(t)
    body = (.92*sin(p)+.33*sin(p*1.748)+.16*sin(p*3.96))*exp(-t*21.2)
    y = body + .53*(wire+.38*np.roll(wire,1))*exp(-t*12.9)
    mix(kit, pos, y, amp, -.087, .00067)


def tom(pos, note, amp=.335, pan=0):
    t = seconds(.846)
    p = tau*hz(note)*(t+.0071*(1-exp(-44*t)))
    y = (sin(p)+.42*sin(p*1.59)+.21*sin(p*2.35))*exp(-t*7.8)+.154*noise(t)*exp(-t*72)
    mix(kit, pos, y, amp, pan, .00065, .12)


def metal(pos, amp, pan, decay=49, reverse=False):
    t = seconds(6.12/decay)
    wire = noise(t)
    y = .48*np.diff(wire, prepend=0)
    for f in (4098, 4813, 5822, 8091, 10852):
        y += .103*sin(tau*t*f + 1.49*sin(t*1627.4))
    y *= exp(-t*decay)
    if reverse:
        mix(kit, pos-t[-1]/beat, y[::-1], amp, pan, .15, .005)
    else:
        mix(kit, pos, y, amp, pan, .0009)


# C sharp minor. Each entry lists the bass, the power chord and four string
# voices. The descending bass under the second melody holds through bar 19.
chords = {
    "i":   (25,37,49,56,64,68), "vi":  (33,45,52,57,61,68),
    "iii": (28,40,52,59,64,68), "vii": (35,47,51,59,63,66),
    "iv":  (30,42,49,57,64,66), "ii":  (26,38,50,57,61,66),
    "V":   (32,44,51,56,60,66), "v":   (35,44,51,56,59,63),
    "i6":  (28,37,52,56,61,68), "b6":  (27,47,51,59,63,66),
    "e6":  (32,40,52,59,64,68), "a6":  (25,45,52,57,61,68),
    "d7":  (36,44,51,57,60,66), "V4":  (32,44,51,56,61,66),
}
score = [
    "i","a6","ii","V",
    "i","vi","iii","b6", "iv","i6","ii","V",
    "iii","b6","i","v", "vi","e6","iv","V",
    "i6","iv","ii","d7",
    "i","vi","iii","vii","iv","V","i","i",
]

# A low choir on the pedal notes opens the scene. The sustained vowels
# also return quietly behind the soaring strings in the second melody.
def choir(pos, key, dur, level):
    t = seconds(beat*dur)
    for channel in (-.72, .72):
        y = 0
        for drift in (-.006,.003,.007):
            f = hz(key)*(1+drift+.003*channel)
            p = t*f*tau + .166*sin(tau*rng.uniform(4.2,5.3)*t+rng.uniform(0,tau))
            for n in range(1, min(20,int(5300/f))):
                weight = (.29/n + .49*exp(-((f*n-566)/132)**2)
                          + .3*exp(-((f*n-1084)/173)**2)+.093*exp(-((f*n-2637)/350)**2))
                y += weight*sin(n*p+rng.uniform(0,tau))
        mix(pit,pos,y,level,channel,.39,.44)


choir(0,49,8.4,.036)
choir(0,56,8.4,.023)
choir(8,50,4.1,.032)
choir(12,44,4.2,.041)
for b in (12,14,16,18,20,24,26,28,30):
    choir(b*4,chords[score[b]][3],4.3,.034)
    choir(b*4,chords[score[b]][2],4.3,.029)


# The high bell introduces the sigh that the lead guitar picks up at bar 4.
for mark, pitch in [(0,80),(1.25,81),(1.5,80),(2.5,76),(3.25,73),
                    (4,80),(5.25,81),(5.5,80),(6.5,76),(7.25,71),
                    (8,78),(9.25,81),(9.5,78),(10.5,74),(11.25,73),
                    (12,72),(12.75,75),(13.5,78),(14.5,81),(15,80)]:
    bell(mark, pitch, .156, .38*sin(mark*2))
for mark, pitch in [(0,37),(4,37),(8,38),(12,32)]:
    bass(mark,pitch-12 if pitch > 34 else pitch,3.82,.216)
    harp(mark,pitch,.117,-.24)
    kick(mark,.34)
    tom(mark,36,.266,.12)
for mark in (2.5, 6.5, 9.5, 10.5, 11.5, 12.75):
    tom(mark,41,.17,-.28)
for i in range(8):
    if i < 5:
        snare(14+i/4, .119+i*.024)
    else:
        tom(14+i/4,48-4*(i-5),.253,(i-6)*.42)
metal(16,.139,-.56,2.,True)

for bar, name in enumerate(score):
    at = 4*bar
    root, guitar, *voicing = chords[name]
    ending = bar >= 29
    bridge = 20 <= bar <= 23
    if bar < 31:
        for i, note in enumerate(voicing):
            dur = 8.34 if bar == 30 else 4
            level = .055 if bar < 4 or bar == 30 else .049
            strings(at+.008*i, note, dur, level, [.37,-.48,.59,-.3][i])
        if 12 <= bar < 20 or 24 <= bar < 29:
            strings(at, voicing[1]+12, 3.94, .039, -.57)
    if ending:
        continue

    # Arpeggios in the left channel answer the sustained notes of the solo.
    if not bridge:
        pattern = (0,1,2,3,2,1,3,2) if bar%2==0 else (0,2,1,3,2,3,1,2)
        for j in range(16):
            if bar < 2 and j % 2:
                continue
            if 12 <= bar < 20 and j % 2:
                continue
            n = voicing[pattern[j%8]] + (12 if bar >= 8 else 0)
            harp(at+j/4, n, (.053 if j%4==0 else .038)*(.95 if bar>=4 else 1.61), -.471)
    if bar < 4:
        continue

    if bar in (4,8,11,12,16,20,21,22,24,26,28):
        metal(at,.152,-.51 if bar%8 else .54,3.03)
    if bar == 20:
        # A single drum under the glassy keyboard cadenza.
        kick(at,.394)
        tom(at,37,.419,.157)
        bass(at,root,3.16,.193)
        continue
    if bridge:
        # Leave space for the solo over a half-time accompaniment.
        for j in (0, 1.5, 3.25):
            kick(at+j,.439)
        snare(at+2,.351)
        for j in range(4):
            metal(at+j,.079,.46,11)
        bass(at,root,1.47,.247)
        bass(at+1.5,root+12,1.61,.191)
        bass(at+3.25,root,.744,.227)
        power(at,guitar,2.63,.118)
        power(at+3.25,guitar,.628,.12,True)
    else:
        fill = bar in (7,11,15,19,27,28)
        kicks = ((0,3,6,8,10,11,14),(0,2,6,8,9,11,14),(0,2,3,6,8,10,14,15))[bar%3]
        for j in kicks:
            if not fill or j < 12:
                kick(at+j/4,.49 if j%4==0 else .407)
        snare(at+1)
        if not fill:
            snare(at+3,.343)
        for j in range(8):
            metal(at+j/2,.061 if j%2 else .079,.54,15 if j in (3,7) else 48)
            bass(at+j/2,root+(12 if j in (3,6) else 0),.494,.249 if j%2==0 else .2)
        if 12 <= bar < 20:
            for j, dur in [(0,1.48),(1.5,.438),(2,1.437),(3.5,.44)]:
                power(at+j,guitar,dur,.113,dur<.5)
        else:
            for j in (0,2,3,5,6,8,10,11,13,14):
                power(at+j/4,guitar,.469 if j in (0,6,8,14) else .236,.127,j not in (0,6,8))
        if fill:
            snare(at+3,.271)
            if bar%8==3:
                snare(at+3.125,.173)
            for j, key in enumerate([50,47,41]):
                tom(at+3.25+j*.25,key,.246,(j-1)*.37)

# Each pair gives a pitch and the number of sixteenth notes it lasts.
lament = [
    [(80,5),(81,1),(80,4),(76,2),(73,2),(75,2)],
    [(76,6),(73,2),(71,2),(69,2),(68,2),(69,2)],
    [(71,3),(76,1),(80,4),(83,3),(81,1),(80,2),(76,2)],
    [(78,6),(75,2),(71,2),(68,2),(66,2),(68,2)],
    [(69,3),(73,1),(78,4),(81,5),(80,1),(78,2)],
    [(80,3),(78,1),(76,4),(73,3),(75,1),(76,2),(80,2)],
    [(81,4),(78,2),(74,2),(73,3),(74,1),(78,2),(81,2)],
    [(80,4),(78,2),(75,2),(72,2),(75,1),(78,1),(81,2),(80,2)],
]
answer = [
    [(83,7),(80,1),(76,3),(78,1),(80,2),(83,2)],
    [(78,4),(75,3),(76,1),(78,4),(80,2),(83,2)],
    [(85,7),(83,1),(80,4),(76,2),(73,2)],
    [(71,4),(75,2),(78,2),(80,5),(78,1),(75,2)],
    [(76,3),(80,1),(81,6),(80,2),(76,2),(73,2)],
    [(71,3),(76,1),(80,4),(83,4),(80,2),(76,2)],
    [(78,3),(81,1),(85,4),(83,2),(81,2),(80,2),(78,2)],
    [(80,6),(75,2),(72,2),(75,2),(78,2),(81,2)],
]
finale = [
    [(85,5),(87,1),(85,4),(80,2),(76,2),(78,2)],
    [(80,5),(81,1),(80,4),(76,2),(73,2),(76,2)],
    [(83,3),(81,1),(80,4),(76,2),(80,2),(83,2),(88,2)],
    [(87,4),(83,3),(81,1),(78,4),(80,2),(83,2)],
    [(85,6),(81,2),(78,3),(76,1),(73,2),(69,2)],
]


def third(note, dominant=False):
    scale = (1,3,4,6,8,9,0 if dominant else 11)
    return max(n for n in range(note-5, note-2) if n % 12 in scale)


def phrase(start, bars, harmony):
    for bar, line in enumerate(bars, start):
        k = 0
        for pitch, length in line:
            pos = 4*bar+k/4
            n = length/4
            v = .19 if length > 2 else .165
            if bar >= 24:
                v *= 1.1
            bend = -2.22 if length >= 4 and k == 0 else -.135
            solo(pos, pitch, n, v, .083, bend)
            if harmony or (bar in (6,8,10,11) and length >= 3):
                other = third(pitch, bar in (10,11,19))
                if bar == 10:
                    other = {81:78,78:74,74:69,73:69}[pitch]
                if bar >= 24 and length > 4:
                    strings(pos,pitch-12,n,.071,-.32)
                solo(pos+.014, other, n, .108 if harmony else .073, -.457, bend*.4)
            if length >= 5:
                bell(pos, pitch, .061, .46)
            k += length
        assert k == 16, bar


phrase(4, lament, False)
phrase(12, answer, True)
phrase(24, finale, True)

# A solo over the break. Hand over the descending figures between harpsichord
# and guitar before the diminished seventh rises through three octaves.
for bar, run in enumerate([
    (68,73,76,80,85,80,76,73,68,73,76,80,83,81,80,76),
    (66,69,73,78,81,78,73,69,66,69,73,78,85,83,81,78),
    (62,66,69,74,78,81,86,81,78,74,73,69,66,62,61,57)
],20):
    for j,pitch in enumerate(run):
        pos=bar*4+j/4
        harp(pos,pitch,.108,-.47)
        if bar == 20:
            bell(pos,pitch,.105,.29)
        elif j < 8 or bar == 22:
            solo(pos,pitch,.242,.157,.255)
        else:
            if j == 8:
                solo(pos,run[4],1.96,.18,.213,-2.21)
            bell(pos,pitch,.069,-.39)
for j in range(24):
    pitch = 54+(j//8)*12+(0,3,6,9,6,9,12,15)[j%8]
    solo(92+j/6,pitch,.169,.166,.171)
    harp(92+j/6,pitch-12,.079,-.513)
    if j%3==0:
        snare(92+j/6,.127+j*.0062)
metal(96,.129,-.47,3.41,True)

# The final dominant strikes as the flower folds. Its first five bell notes
# return at half speed over the last C sharp minor chord.
for j in (0,1.5,2.5):
    kick(116+j)
    power(116+j,44,1.37 if j==0 else .43,.123)
    bass(116+j,32,1.33 if j==0 else .448,.243)
tom(116,38,.393)
metal(116,.172,.37,2.49)
for k,pitch in enumerate((72,75,78,81,84,81,78,75)):
    solo(116+k/4,pitch,.241,.173)
solo(118,72,1.76,.2,-.101,-.57)
metal(120,.137,.46,2.09,True)
kick(120,.48)
tom(120,37,.363)
metal(120,.187,-.472,2.33)
power(120,37,4.12,.132)
bass(120,25,4.84,.279)
solo(120,73,3.76,.151,.021,-1.1)
for i,n in enumerate((37,44,49,52,56,61,64,68,73)):
    harp(120+i*.153,n,.123,-.65+i*.14)
for j,n,v in ((0,80,.193),(2.5,81,.127),(3,80,.156),(5,76,.107),(6.5,73,.099)):
    bell(120+j,n,v,.39*sin(j+1.2))


def cabinet(stem, bottom, top, mid, boost):
    # Smooth high and low cuts plus the midrange resonance of a speaker.
    freq = np.fft.rfftfreq(samples,1/rate)
    curve = 1/(1+(freq/top)**6) * (1-1/(1+(freq/bottom)**4))
    curve *= 1+boost*exp(-((freq-mid)/(.44*mid))**2)
    for channel in range(2):
        spectrum = np.fft.rfft(stem[:,channel])
        stem[:,channel] = np.fft.irfft(spectrum*curve,n=samples)


cabinet(rhythm,106,5100,1525,.78)
cabinet(lead,159,4830,1630,.195)
cabinet(low,29,1990,78,.41)
cabinet(kit,34,13200,3400,.14)


def echo(stem, delay, amount):
    shift = int(delay*rate)
    stem[shift:] += stem[:-shift,::-1] * amount


for delay, amount in ((.034,.081),(.75*beat,.195),(beat,.091)):
    echo(lead,delay,amount)
echo(bells,.75*beat,.235)
echo(bells,.5*beat,.122)
echo(pit,.053,.191)

# A different room response for each ear. The bass and guitar attacks stay dry.
wet = .82*bells+.57*lead+.76*pit+.28*kit+.216*rhythm
music = .697*lead+1.158*rhythm+pit+1.034*kit+1.05*low+.818*bells
for channel in range(2):
    count = 1<<22
    decay = 3.93
    t = seconds(decay)
    impulse = noise(t)*exp(-6.6*t/decay)*np.minimum(1,t*21)
    impulse[:round(.026*rate)] = 0
    impulse *= .463/np.linalg.norm(impulse)
    spectrum = np.fft.rfft(impulse,count) * np.fft.rfft(wet[:,1-channel],count)
    spectrum /= 1+(np.fft.rfftfreq(count,1/rate)/5700)**2
    music[:,channel] += np.fft.irfft(spectrum,count)[:samples]

music = .841*np.tanh(music*.797)
fade = round(2.48*rate)
music[-fade:] *= np.cos(np.linspace(0,np.pi/2,fade))[:,None]**2
music[:275] *= np.linspace(0,1,275)[:,None]
dest = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "lotus-b.mp3"
dest.parent.mkdir(exist_ok=True)
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(rate),"-ac","2",
                "-i","pipe:0","-threads","1","-c:a","libmp3lame","-b:a","192k",
                "-metadata","title=One Night to Bloom",str(dest)],
               input=music.astype('<f4').tobytes(),check=True)
