"""Edict of the Twin Blades. Render the Jade General's battle theme to MP3."""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
beat = 60 / 164
size = round(49.1 * rate)
tau = 2 * np.pi
rng = np.random.default_rng(7781)
out = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "mantis-b.mp3"
buses = {name: np.zeros((size, 2), dtype=np.float32)
         for name in ("drums", "bass", "guitars", "solo", "strings", "keys")}
duck = np.ones(size, dtype=np.float32)


def time(seconds):
    return np.arange(round(rate * seconds)) / rate


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def place(bus, at, sound, gain, pan=0, attack=.0015, release=.018):
    start = round(at * beat * rate)
    n = min(len(sound), size - start)
    if n < 1:
        return
    y = sound[:n] * (gain * rng.uniform(.963, 1.035))
    if attack:
        samples = min(len(y), round(attack * rate))
        y[:samples] *= np.linspace(0, 1, samples)
    samples = min(len(y), round(release * rate))
    y[-samples:] *= np.linspace(1, 0, samples)
    buses[bus][start:start+n, 0] += y * np.sqrt(1 - pan)
    buses[bus][start:start+n, 1] += y * np.sqrt(1 + pan)


def spectrum(sound, points):
    # Filter both the amplified instruments and the percussion noise in
    # the frequency domain. Silence at the ends keeps the tails separate.
    frequencies, amplitude = zip(*points)
    curve = np.interp(np.fft.rfftfreq(len(sound), 1 / rate), frequencies, amplitude)
    return np.fft.irfft(np.fft.rfft(sound) * curve, n=len(sound))


def bell(at, note, level, pan):
    t = time(2.55)
    phase = tau * hz(note) * t
    y = sum(gain * np.sin(phase * ratio) * np.exp(-decay * t)
            for ratio, gain, decay in [(1, .87, 1.75), (1.005, .52, 1.63), (2.012, .35, 2.1),
                                       (2.72, .28, 4.6), (4.12, .14, 5.7), (6.35, .12, 7.1)])
    place("keys", at, y, level, pan, release=.35)


def pluck(at, note, level, pan):
    # A bright pair of slightly mistuned harpsichord strings.
    t = time(.45)
    phase = tau * hz(note) * t
    y = sum(np.sin(phase * h * (1 + .00004*h*h)) *
            np.exp(-t * (6 + h * 1.47)) * np.sin(1.76*h) / h**.61
            for h in range(1, 12))
    y += .44 * np.sin(phase * .997) * np.exp(-t*6.8)
    place("keys", at, y, level, pan, attack=.001, release=.09)


def strings(at, length, chord, level):
    for i, note in enumerate(chord):
        t = time(length * beat + .192)
        phase = tau * hz(note) * t
        vibrato = .17 * np.sin(t * 31 + i) + .09 * np.sin(t * 24 + i * 3.1)
        a = phase * .996 + vibrato
        b = phase * 1.006 - vibrato
        y = sum((np.sin(a * h) + np.sin(b * h)) / h**.94 for h in range(1, 9)) * .5
        y *= .86 + .14 * np.sin(tau * .76 * t + i)
        place("strings", at + .008*i, y, level, [-.54, .54, -.23, .31][i], .093, .203)


def horn(at, note, length, level, pan):
    t = time(length * beat + .132)
    phase = tau * hz(note) * (t - .00049*(1-np.exp(-t*58)))
    rise = np.minimum(1, t * 21)
    y = np.zeros_like(t)
    for h, gain in enumerate([1, .76, .52, .24, .27, .14, .095], 1):
        y += (np.sin(phase*h) + .67*np.sin(phase*h*1.004)) * gain * rise**(h*.4)
    place("strings", at, y, level, pan, .023, .142)


def bass(at, note, length, gain):
    t = time(beat * length + .014)
    phase = tau * hz(note) * (t + .00069 * (1 - np.exp(-t*92)))
    thumb = np.sin(phase) + .43*np.sin(phase*2) + .24*np.sin(phase*3)
    thumb += .42 * np.sin(phase*5) * np.exp(-34*t)
    y = (.75 * np.tanh(1.51*thumb) + .32*np.sin(phase)) * np.exp(-1.28*t)
    place("bass", at, y, gain, attack=.004, release=.035)


def power(at, note, length, gain, muted=False):
    # Independent performances through the left and right amplifiers.
    for side in (-1, 1):
        t = time(beat * length + .017)
        attack = 1 - np.exp(-95*t)
        pitch = hz(note) * (1 + side * .0028 + rng.uniform(-.0014, .0014))
        x = tau * pitch * (t + .0011 * attack)
        raw = np.zeros_like(t)
        fifth = 2**.5 if note == 42 else 1.5006  # F sharp diminished
        for ratio, strength in [(1, 1), (fifth, .69), (2.001, .38)]:
            phase = x * ratio + rng.uniform(-.23, .23)
            brightness = np.exp(-t*(32 if muted else 10))
            raw += strength * (np.sin(phase) + .52*np.sin(phase*2.001) +
                               (.28*np.sin(phase*3.002) + .22*np.sin(phase*5.003))*brightness)
        raw += .15 * rng.normal(size=len(t)) * np.exp(-t*147)
        value = np.tanh((2.74*raw+.076)*np.exp(-t*(17.4 if muted else 1.7)))
        value *= np.exp(-t*(7.2 if muted else .8))
        place("guitars", max(0, at + .012*side + rng.uniform(-.008, .008)), value,
              gain, .86*side, .0013, .019 if muted else .048)


def lead(at, note, length, gain, pan, slide=0, bend=0):
    # Let vibrato gather after each pick attack. Integrate instantaneous pitch
    # for the scoop, pre-bend and return rather than resetting the waveform.
    t = time(beat * length + .027)
    rise = np.clip(7 * (t - .055), 0, 1)
    vibrato = .183 * rise * np.sin(tau * 5.74*t + at)
    offset = slide * np.exp(-t * 86) + vibrato
    if bend:
        offset += bend * np.minimum(1, t*9) * np.minimum(1, (t[-1]-t)*7)
    phase = tau * hz(note) * np.cumsum(2 ** ((offset + .043*pan) / 12)) / rate
    harmonics = .51*np.sin(phase*2+.48) + .33*np.sin(phase*3-.31) + .14*np.sin(phase*5)
    pick = .089 * rng.normal(size=len(t)) * np.exp(-t*169)
    core = np.sin(phase) + harmonics*(.52+.67*np.exp(-9*t)) + pick
    tone = np.tanh(1.96 * core + .08) + .21*np.sin(phase*1.002)
    y = tone * (.755 + .195*np.exp(-5*t)) * np.exp(-.39*t)
    place("solo", at, y, gain, pan, .003, .027)


def percussion():
    sounds = {}
    for kind, center in [("kick", 51), ("snare", 192), ("floor", 84), ("mid", 116), ("high", 157)]:
        sounds[kind] = []
        for _ in range(4):
            t = time(.48)
            noise = rng.normal(size=len(t))
            center_pitch = center * rng.uniform(.98, 1.02)
            if kind == "kick":
                phase = tau * (center_pitch*t + 1.97*(1-np.exp(-t*66)))
                tone = np.sin(phase) + .24*np.sin(phase*2)*np.exp(-25*t)
                y = np.tanh(1.45*tone) * np.exp(-t*13.7)
                click = spectrum(noise, [(0, 0), (1700, .03), (4100, .64), (7900, .07), (12500, 0)])
                y += .54*click*np.exp(-t*180)
            elif kind == "snare":
                phase = tau * (center_pitch*t + .41*(1-np.exp(-t*99)))
                y = (.82*np.sin(phase) + .39*np.sin(phase*1.69))*np.exp(-24*t)
                wires = spectrum(noise, [(0, 0), (180, 0), (1200, 1.05), (4500, .8), (9300, .39), (14700, 0)])
                y += wires * (.95*np.exp(-t*13)+.48*np.exp(-t*205))
                y = np.tanh(y*1.27)
            else:
                phase = tau * (center_pitch*t + .83*(1-np.exp(-32*t)))
                y = (.92*np.sin(phase)+.45*np.sin(phase*1.54))*np.exp(-11*t)
                y += noise*.15*np.exp(-t*47)
            sounds[kind].append(y)

    for kind, seconds, decay in [("hat", .175, 42), ("open", .53, 11), ("ride", .92, 6), ("crash", 2.18, 2.8)]:
        sounds[kind] = []
        for _ in range(3):
            t = time(seconds)
            noise = rng.normal(size=len(t))
            shine = [(0, 0), (600, 0), (2700, .24 if kind == "crash" else .05), (6700, .83),
                     (9100, .68), (12700, .66), (17600, 0)]
            y = spectrum(noise, shine)
            frequencies = rng.uniform(2940, 9040, size=12)
            y += .042 * sum(np.sin(tau*f*t) for f in frequencies)
            if kind == "ride":
                y += .31*np.sin(tau*2734*t) * np.exp(-2*t)
            sounds[kind].append(y*np.exp(-decay*t))
    return sounds


kit = percussion()


def hit(kind, at, gain=1, pan=0):
    levels = {"kick": .553, "snare": .412, "floor": .369, "mid": .32, "high": .295,
              "hat": .109, "open": .129, "ride": .106, "crash": .165}
    y = kit[kind][rng.integers(0, len(kit[kind]))]
    place("drums", at, y, levels[kind]*gain, pan, .00056, .025)
    if kind == "kick":
        t = time(.205)
        start = round(at * beat * rate)
        n = min(len(t), size-start)
        duck[start:start+n] *= 1 - .185*gain*np.exp(-t[:n]*24)


# The bass, guitar root and string voicing can move independently.
# The pedal in the opening gives way to a falling third in the refrain.
chords = {
    "e": (28, 40, [52, 59, 64, 67]),
    "c": (36, 48, [52, 55, 60, 64]),
    "a": (33, 45, [52, 57, 60, 69]),
    "b": (35, 47, [51, 57, 59, 66]),
    "d": (38, 50, [54, 57, 62, 66]),
    "g": (31, 43, [50, 55, 59, 67]),
    "f": (30, 42, [54, 57, 60, 69]),
    "G/B": (35, 43, [50, 55, 59, 67]),
    "C/E": (28, 40, [52, 55, 60, 67]),
    "a/E": (28, 40, [52, 57, 60, 69]),
    "B7b9": (35, 47, [51, 57, 60, 66]),
    "E": (28, 40, [52, 56, 59, 64]),
}
bars = ("e C/E a/E b:B7b9 "
        "e c d G/B:b e c a:f b "
        "g d e b "
        "a:d g:c f:b e:B7b9 "
        "e c d G/B:b e c a:f b "
        "e c f:b B7b9").split()

for bar, symbol in enumerate(bars):
    sections = symbol.split(":")
    length = 4 / len(sections)
    at = bar * 4
    for part, name in enumerate(sections):
        root, fifths, pad = chords[name]
        now = at + part*length
        span = 3 if bar == 31 else length
        strings(now, span, pad, .057 if 12 <= bar <= 15 or bar < 4 else .042)
        if bar < 4:
            for k in range(round(span*4)):
                order = [0, 1, 2, 3, 1, 2, 0, 1, 3, 2, 1, 3, 2, 1, 2, 3]
                key = pad[order[k]] + (24 if k in [3, 11] else 12)
                pluck(now+k/4, key, .126 if k%4 == 0 else .091, -.53+.32*(k%3))
            bass(now, root, span, .26)
            if bar in (0, 2):
                bell(now, pad[0]+24, .115, .31)
                power(now, fifths, 1.48, .095)
            if bar == 3:
                for k in range(4):
                    power(now+k/2, fifths, .37, .116, True)
            continue

        # In the two fast passages accent 3 + 3 + 2 in the guitars. In the
        # bridge leave room for the horns with longer sustained power chords.
        broad = 12 <= bar <= 15 or bar >= 28
        for k in range(round(span*4)):
            pos = now + k/4
            if broad:
                if k%8 in (0, 6) and bar < 31:
                    duration = min(span-k/4, 1.47 if k%8 == 0 else .426)
                    power(pos, fifths, duration, .116, k%8 == 6)
                    bass(pos, root, duration, .248)
            else:
                q = k % 8
                if q in (0, 2, 3, 5, 6, 7):
                    accented = q in (0, 3, 6)
                    duration = .46 if q in (0, 3) else .215
                    power(pos, fifths, duration, .151 if accented else .12, q not in (0, 3))
                    bass(pos, root + (12 if q == 5 else 0), duration,
                         .251 if accented else .205)
            if bar >= 28 or 20 <= bar <= 25 or (4 <= bar <= 11 and k%2 == 1):
                key = pad[[0, 2, 1, 3, 0, 1, 2, 1][k%8]] + 12
                pluck(pos, key, .047 if bar < 28 else .069, -.54)

    if bar < 4:
        for q in ([0, 6, 12] if bar < 3 else [0, 4, 8, 10, 12, 14]):
            hit("kick", at+q/4, 1 if q == 0 else .8)
        if bar < 3:
            for q, kind in [(0, "floor"), (3, "mid"), (6, "floor"), (10, "high"), (12, "floor")]:
                hit(kind, at+q/4, .89 if q%2 == 0 else .74, .36 if q%3 == 0 else -.33)
        else:
            for k in range(8):
                hit("snare", at+2+k/4, .45+k*.075)
        continue

    if bar in (4, 6, 8, 12, 14, 16, 20, 22, 24, 28, 30):
        hit("crash", at, 1, .52 if bar%4 else -.46)
    if bar in (11, 15, 19, 27):
        for k, kind in enumerate(["snare", "snare", "high", "high", "mid", "mid", "floor", "floor"]):
            hit(kind, at+2+k/4, .84+.16*(1-k%2), -.39+.103*k)
    broad = 12 <= bar <= 15 or bar >= 28
    for k in range(12 if bar == 31 else 16):
        pos = at+k/4
        if broad:
            kicks = [0, 3, 6, 10, 11, 14]
        elif 16 <= bar <= 19 or 24 <= bar <= 27:
            kicks = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15]
        else:
            kicks = [0, 2, 3, 6, 8, 10, 11, 14]
        if k in kicks:
            hit("kick", pos, .98 if k%2 == 0 else .766)
        fill = bar in (11, 15, 19, 27) and k >= 8
        if not fill and k in ([8] if broad else [4, 12]):
            hit("snare", pos+.009, 1, -.08)
        if not fill and k%2 == 0:
            cymbal = "open" if k%8 == 6 else ("ride" if 16 <= bar < 28 else "hat")
            hit(cymbal, pos, .94 if k%4 == 0 else .73, .44)

# Pitches in MIDI numbers, durations in sixteenths. The opening leap down
# a fourth returns in both halves of the refrain. The answer climbs an octave.
theme = [
    [(76,3), (71,1), (79,4), (78,2), (76,2), (75,1), (76,1), (78,1), (75,1)],
    [(76,6), (72,2), (67,3), (71,1), (72,2), (76,2)],
    [(78,3), (74,1), (81,4), (79,2), (78,2), (76,2), (74,2)],
    [(71,2), (74,2), (79,3), (78,1), (75,4), (71,2), (75,2)],
    [(76,3), (71,1), (79,4), (83,3), (82,1), (83,2), (86,2)],
    [(88,6), (86,2), (84,2), (83,2), (81,2), (79,2)],
    [(81,3), (79,1), (76,2), (72,2), (78,2), (81,2), (84,2), (83,2)],
    [(78,2), (75,4), (71,2), (75,1), (76,1), (78,1), (75,1), (76,2), (78,2)],
]
second = [
    [71, 67, 76, 74, 71, 71, 72, 75, 71],
    [72, 67, 64, 67, 67, 72],
    [74, 69, 78, 76, 74, 72, 69],
    [67, 71, 74, 74, 71, 66, 71],
    [71, 67, 76, 79, 78, 79, 83],
    [84, 83, 79, 79, 78, 76],
    [76, 76, 72, 69, 72, 78, 81, 78],
    [75, 71, 66, 71, 72, 75, 71, 72, 75],
]

# In the repeat drop the last phrase into a descending sequence and a
# further diminished run to delay the resolution by a bar.
last = [
    [(81,3), (76,1), (84,4), (84,1), (83,1), (81,1), (78,1), (75,2), (72,2)],
    [(71,3), (66,1), (75,4), (78,1), (81,1), (84,1), (87,1), (90,2), (87,2)],
]
last_harmony = [[76,72,81,81,79,78,75,72,66], [66,63,71,75,78,81,84,87,84]]

for start in (4, 20):
    for i in range(8):
        reprise = start == 20
        variant = reprise and i >= 6
        music = last[i-6] if variant else theme[i]
        harmony = last_harmony[i-6] if variant else second[i]
        assert len(music) == len(harmony) and sum(n for p, n in music) == 16
        at = (start+i)*4
        for j, (pitch, n) in enumerate(music):
            duration = n/4
            volume = .182 if n >= 3 else .163
            lead(at, pitch, duration, volume, .155, -.68 if n >= 3 else 0)
            if reprise or i >= 4 or j < 3:
                lead(at+.016, harmony[j], duration, .119 if reprise else .093, -.48)
            if reprise and n >= 3:
                horn(at, pitch-12, duration, .059, .42)
            at += duration

# Half-time horn calls over a held countermelody. The harpsichord replies
# to each call from across the stereo field.
calls = [
    [(67,6), (62,2), (71,4), (69,2), (67,2)],
    [(66,6), (62,2), (69,4), (74,4)],
    [(71,6), (67,2), (76,4), (74,2), (71,2)],
    [(75,4), (71,2), (66,2), (69,3), (66,1), (63,4)],
]
for i, phrase in enumerate(calls):
    at = 48+i*4
    lead(at, (83, 81, 79, 78)[i], 3.64, .092, .49, -1.28, 0)
    for key, n in phrase:
        horn(at, key, n/4, .103, -.19)
        horn(at, key-12, n/4, .06, .22)
        at += n/4
    for j, key in enumerate([[86,83,79,74], [81,78,74,69], [83,79,76,71], [84,81,78,75]][i]):
        pluck(51+i*4+j/4, key, .144, -.46)

# Exchanges in a circle of fifths. Each run crosses two chords, and
# a triplet ascent breaks through on the last dominant.
runs = [
    [69,76,72,76,81,76,84,81,78,81,86,81,78,76,74,69],
    [67,74,71,74,79,74,83,79,76,79,84,79,76,74,72,67],
    [66,69,72,75,78,75,72,69,71,75,78,81,84,81,78,75],
    [76,71,67,71,76,79,83,88],
]
for i, notes in enumerate(runs):
    for j, key in enumerate(notes):
        at = 64+4*i+j/4
        if i % 2:
            lead(at, key, .245, .163, .25)
            pluck(at, key, .065, -.48)
        else:
            pluck(at, key, .209, -.39)
            lead(at, key-12, .23, .111, .36)
    if i in (0, 2):
        lead(64+4*i, 79 if i == 0 else 76, 1.85, .13, .3, -.63, 2)
        lead(66+4*i, 78, 1.87, .117, .31)
for j, key in enumerate([63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 84, 87]):
    at = 78+j/6
    lead(at, key, .156, .168, .24)
    pluck(at, key, .082, -.43)

# A broad final statement. The E major end chord rings from 46.46 s.
coda = [
    (88,6,83), (83,2,79), (79,4,76), (78,2,74), (76,2,71),
    (84,6,79), (79,2,76), (76,4,72), (74,2,71), (72,2,67),
    (78,4,72), (81,2,78), (84,2,81), (83,4,78), (78,4,75),
    (75,3,71), (71,1,66), (78,4,75), (87,4,83),
]
at = 112
for pitch, length, lower in coda:
    lead(at, pitch, length/4, .19, .18, -.92 if length > 2 else 0)
    lead(at+.012, lower, length/4, .118, -.46)
    horn(at, pitch-12, length/4, .06, .36)
    at += length/4
assert at == 127
for pos in (124, 125, 126):
    hit("floor", pos, .95)
    bass(pos, 35, .71, .232)
    hit("snare", pos, .87)
    hit("crash", pos, .61, .38)
    power(pos, 47, .71, .12)
hit("kick", at)
hit("floor", at)
hit("crash", at, 1.2, -.23)
power(at, 40, 3.5, .141)
bass(at, 28, 3.7, .275)
lead(at, 88, 3.36, .182, .23, -1)
lead(at, 80, 3.31, .117, -.39)
strings(at, 4.3, chords["E"][2], .092)
for pitch in [52, 59, 64, 68, 71, 76, 83, 88]:
    bell(at+(pitch-52)*.006, pitch, .065, rng.uniform(-.5, .5))


# Cabinet response, a stereo dotted-eighth repeat and the hall tail. Keep
# the kick and bass mostly dry to preserve space between rapid attacks.
def filter_bus(name, curve):
    for channel in (0, 1):
        buses[name][:,channel] = spectrum(buses[name][:,channel], curve)


filter_bus("guitars", [(0,0), (65,.12), (148,1.17), (340,.78), (650,.55),
                       (1290,1.31), (2300,1.42), (3600,1.33), (4750,.35), (6600,.039), (8100,0)])
filter_bus("solo", [(0,0), (186,.13), (339,.88), (610,.98), (1310,.92),
                    (2100,.82), (3120,.79), (4440,.24), (5800,.025), (7200,0)])
filter_bus("drums", [(0,0), (29,.57), (55,1.05), (350,1), (4500,1.04), (16500,.77), (21600,0)])

solo = buses["solo"]
dry = solo.copy()
for beats, strength, flip in [(.75,.173,-1), (1.5,.083,1), (2.25,.041,-1)]:
    delay = round(rate*beat*beats)
    solo[delay:] += dry[:-delay,::flip] * strength

mix = buses["drums"].copy()
room = np.zeros_like(mix)
sends = {"drums": .23, "bass": .04, "guitars": .15, "solo": .47, "keys": .53, "strings": .51}
for name, sound in buses.items():
    if name != "drums":
        mix += sound * duck[:,None]
    room += sends[name] * sound

for channel in (0, 1):
    t = time(1.82)
    impulse = rng.normal(size=len(t)) * np.exp(-3.41*t) * np.minimum(1, t*29)
    impulse[t<.029] = 0
    impulse = spectrum(impulse, [(0,0), (113,.026), (370,.94), (1200,1), (4100,.53), (8400,.04), (12000,0)])
    impulse /= np.linalg.norm(impulse)
    n = size + len(impulse)
    hall = np.fft.irfft(np.fft.rfft(room[:,channel], n)*np.fft.rfft(impulse, n), n)
    mix[:,channel] += .354 * hall[:size]

for at, gain in [(.018,.139), (.031,.18), (.061,.141), (.076,.091)]:
    offset = round(rate*at)
    mix[offset:] += room[:-offset,::-1]*gain
mix = .754 * np.tanh(mix * .745)
mix[-rate:] *= np.linspace(1, 0, rate)[:,None]**1.35
print("Peak %.2f dBFS, RMS %.2f dBFS" % (20*np.log10(np.abs(mix).max()), 10*np.log10((mix**2).mean())))
out.parent.mkdir(exist_ok=True)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "2",
                "-i", "pipe:0", "-codec:a", "libmp3lame", "-b:a", "192k", "-metadata",
                "title=Edict of the Twin Blades", str(out)], input=mix.astype("<f4").tobytes(), check=True)
