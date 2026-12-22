"""March of the Thunder Kings, for Erawan of the Monsoon.
Run with Python, numpy and ffmpeg from anywhere inside the Villa.
"""
import os
from pathlib import Path
import subprocess

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
beat = 60 / 164
tau = 2 * np.pi
rng = np.random.default_rng(237)
mix = np.zeros((round(49.1 * rate), 2), np.float32)
hall = np.zeros_like(mix)
echo = np.zeros_like(mix)
guitars = np.zeros_like(mix)
lead = np.zeros_like(mix)


def add(bus, at, samples, gain, pan=0):
    i = round(at * rate * beat)
    n = min(len(mix) - i, len(samples))
    if n > 0:
        bus[i:i + n, 0] += samples[:n] * (gain * np.sqrt(1 - pan))
        bus[i:i + n, 1] += samples[:n] * (gain * np.sqrt(1 + pan))


def envelope(t, attack, release):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def play(kind, note, at, beats, gain, pan=0, bend=0):
    duration = beats * beat
    tail = {"horn": .081, "strings": .21, "lead": .044, "bell": .47}.get(kind, .014)
    t = np.arange(round((duration + tail) * rate), dtype=np.float32) / rate
    pitch = 440 * 2 ** ((note - 69) / 12)
    phase = t * pitch * tau
    bus = mix
    release = tail
    attack = .003
    send = .08

    if kind == "horn":
        # A scoop from below, then a bloom of even harmonics as the
        # section opens up. The shorter attacks speak like trumpets.
        attack = min(.051, duration * .225)
        phase += pitch * .0028 * np.exp(-t * 36)
        phase += .068 * np.sin(34 * t) * np.minimum(1, t * 2)
        loud = np.clip(t * 21, 0, 1) * (.79 + .21 * np.exp(-t * 5.4))
        air = np.zeros_like(t)
        for detune in (.9965, 1.003, 1.0002):
            p = phase * detune
            wave = np.sin(p - (.29 + .26 * loud) * np.sin(p))
            buzz = np.sin(2 * p + 1.33 * loud * np.sin(p))
            air += .93 * wave + .74 * loud * buzz + .42 * loud * np.sin(4 * p + 1.7 * loud * np.sin(p))
            air += .27 * loud ** 2 * np.sin(7 * p + 1.2 * loud * np.sin(p))
        y = np.tanh(.43 * air) * (.69 + .31 * loud)
        send = .37
    elif kind == "strings":
        attack = min(.093, duration * .3)
        phase += .19 * np.sin(t * 31) * np.minimum(1, t * 4)
        y = sum(np.sin(k * phase * f + .19 * k) / k
                for k in range(1, 8) for f in (.992, 1.006)) * .47
        y *= .64 + .36 * np.sin(np.pi * np.clip(t / duration, 0, 1))
        send = .51
    elif kind == "lead":
        # Pick, bend, vibrato and a pair of slightly detuned strings
        if bend:
            phase += bend * pitch * tau * .05946 * .054 * (np.exp(-t / .054) - 1)
        phase += .00106 * pitch * np.sin(36.9 * t) * np.clip((t - .058) * 5.5, 0, 1)
        phase += .157 * np.exp(-170 * t)
        pick = .21 * rng.normal(size=len(t)) * np.exp(-220 * t)
        y = np.sin(phase) + .55 * np.sin(2 * phase + .47) + .304 * np.sin(3 * phase - .16) + .142 * np.sin(4 * phase)
        y = np.tanh(2.54 * (y + .22 * np.sin(phase * 1.004) + pick))
        y *= .59 + .41 * np.exp(-3.3 * t)
        bus = lead
        send = .2
        add(echo, at + .75, y, gain * .23, -.49)
        add(echo, at + 1.5, y, gain * .091, .59)
    elif kind == "bell":
        attack = .002
        y = sum(np.sin(k * phase) * np.exp(-decay * t) * level for k, decay, level in
                [(1, 4.6, .86), (1.998, 6.7, .42), (2.694, 8.4, .23), (4.11, 11, .33), (5.21, 17, .23)])
        send = .68
    elif kind == "bass":
        phase += .069 * (1 - np.exp(-230 * t))
        y = np.tanh(1.51 * np.sin(phase) + .226 * np.sin(2 * phase) + .233 * np.sin(3 * phase))
        y += np.sin(phase * 5) * .19 * np.exp(-13 * t)
        y *= .66 + .34 * np.exp(-5 * t)
        send = 0
    elif kind == "guitar":
        phase = phase * (1 + pan * .005)
        phase += .24 * (1 - np.exp(-65 * t))
        mute = beats < .48
        tone = np.zeros_like(t)
        for ratio, level in [(1, 1), (1.498, .78), (2.003, .46)]:
            p = phase * ratio
            tone += level * (np.sin(p) + .47 * np.sin(2 * p + .24) + .29 * np.sin(3 * p + 1.6))
        pick = .22 * rng.normal(size=len(t)) * np.exp(-194 * t)
        y = np.tanh(3.3 * (tone + pick) * np.exp(-t * (7.1 if mute else 1.12)))
        y *= .43 + .57 * np.exp(-t * (8 if mute else 1.96))
        bus = guitars
        send = 0
    y *= envelope(t, attack, release)
    add(bus, at, y, gain, pan)
    if send:
        add(hall, at, y, gain * send, pan)


def drum(kind, at, gain, pan=0, pitch=80):
    duration = {"crash": 1.72, "reverse": 1.21, "hat": .108, "open": .353, "gong": 3.75,
                "snare": .352, "timp": 1.02, "tom": .54, "kick": .342}[kind]
    t = np.arange(round(duration * rate), dtype=np.float32) / rate
    noise = rng.normal(size=len(t)).astype(np.float32)
    send = .18
    if kind == "kick":
        y = np.sin(tau * (52 * t + 1.79 * (1 - np.exp(-51 * t)))) * np.exp(-13.7 * t)
        y += .39 * np.sin(tau * (82 * t + 1.14 * (1 - np.exp(-145 * t)))) * np.exp(-39 * t)
        y += .305 * noise * np.exp(-222 * t)
        send = 0
    elif kind == "snare":
        head = np.sin(tau * (183 * t + .57 * (1 - np.exp(-112 * t))))
        head += .42 * np.sin(tau * 327 * t)
        y = head * np.exp(-23 * t) + .53 * noise * np.exp(-15 * t)
        y += .285 * np.diff(noise, prepend=0) * np.exp(-24 * t)
        send = .35
    elif kind in ("crash", "reverse", "hat", "open"):
        y = .34 * np.diff(noise, prepend=0)
        y += .11 * sum(np.sin(tau * f * t) for f in (3621, 4438, 5878, 6928, 8837, 11365))
        y *= .21 * np.exp(-26 * t) + .79 * np.exp(-4.1 * t / duration)
        if kind == "reverse":
            y = y[::-1]
    elif kind == "gong":
        y = sum((1 / f ** .61) * np.sin(tau * (f * pitch * t + .42 * f * np.sin(5.6 * t)))
                * np.exp(-t * (1.07 + f * .16)) for f in (1, 1.54, 1.559, 2.4, 3.12, 4.9, 7.68, 11.1))
        send = .56
    else:
        p = tau * (t * pitch + .51 * (1 - np.exp(-58 * t)))
        y = (np.sin(p) + .63 * np.sin(p * 1.5) + .34 * np.sin(p * 1.98) + .24 * np.sin(p * 2.44))
        y *= np.exp(-t * (5.7 if kind == "timp" else 11))
        y += .31 * noise * np.exp(-121 * t)
        send = .44
    y *= envelope(t, .00073, .028)
    add(mix, at, y, gain, pan)
    if send:
        add(hall, at, y, gain * send, pan)


# Bass and upper voices, with the occasional first inversion
chords = {
    "a": (33, 57, 60, 64), "f": (29, 57, 60, 65), "g": (31, 55, 59, 62),
    "e": (28, 56, 59, 64), "d": (38, 57, 62, 65), "b": (35, 54, 59, 63),
    "c": (36, 55, 60, 64), "C": (28, 55, 60, 64), "E": (32, 56, 59, 64)
}
progression = "afde" "afge" "adbe" "cgaE" "fCde" "agfe" "de" "afge"
assert len(progression) == 30

# Processional horn call, answered a fifth above over a snare roll
for b, n, length in [
    (0, 52, 1.41), (1.5, 52, .39), (2, 57, 1.49), (3.5, 60, .4),
    (4, 65, 1.72), (6, 64, .71), (6.75, 62, .24), (7, 60, .82),
    (8, 62, 1.45), (9.5, 65, .37), (10, 69, 1.88),
    (12, 68, 1.43), (13.5, 64, .41), (14, 71, .82), (15, 68, .56)
]:
    play("horn", n, b, length, .148, -.11)
    play("horn", n - 12, b, length, .091, .32)
    if b >= 6:
        play("horn", n + 12, b + .028, length, .049, .14)
for b in (0, 2, 3.5, 4, 6, 7.5, 8, 9.5, 10, 11.5, 12, 14):
    drum("timp", b, .253 if b % 2 == 0 else .171, -.26, 73.42 if b == 8 else (82.4 if b >= 12 else 55))
for step in range(21):
    drum("snare", 13 + step / 8, .033 + step * .0051, (-1) ** step * .12)
for onset, velocity in ((4, .103), (5.5, .075), (5.75, .054), (6, .146), (7.75, .041),
                        (8, .15), (9.5, .091), (10, .18), (11, .048), (11.5, .097), (12, .175)):
    drum("snare", onset, velocity, -.14)
drum("reverse", 16 - 1.21 / beat, .225)
drum("gong", 0, .143, -.13, 55)

# Note lengths in quarter notes. The ascending fourth and the falling
# semitone meet in different harmonies each time the march returns.
march = [
    [(76,.75), (81,1.25), (80,.5), (81,.5), (84,.75), (83,.25)],
    [(81,1.5), (77,.5), (76,.75), (77,.25), (81,1)],
    [(79,.75), (74,.25), (71,.5), (74,.5), (79,.75), (81,.25), (83,.5), (84,.5)],
    [(83,1.25), (80,.25), (76,.5), (75,.25), (76,.25), (80,.5), (83,.75), (80,.25)],
    [(76,.75), (81,1.25), (80,.5), (81,.5), (84,.5), (88,.5)],
    [(89,1.25), (88,.25), (86,.5), (81,.5), (77,.5), (74,.5), (77,.5)],
    [(78,.75), (83,.75), (78,.5), (75,.5), (78,.5), (81,.5), (83,.5)],
    [(80,1.5), (76,.5), (71,.5), (76,.5), (80,.5), (83,.5)]
]
bridge = [
    [(84,2), (83,.5), (81,.5), (79,1)],
    [(83,1.5), (81,.5), (79,.5), (74,.5), (71,.5), (74,.5)],
    [(76,.75), (81,1.25), (84,.75), (88,1.25)],
    [(87,.25), (88,.25), (83,1), (80,.5), (76,1.5), (80,.5)],
    [(81,.75), (84,.75), (89,.5), (88,1), (86,.5), (84,.5)],
    [(88,1.5), (84,.5), (79,.75), (76,.25), (79,1)],
    [(77,.75), (81,.75), (86,.5), (89,.75), (88,.25), (86,.5), (81,.5)],
    [(83,.5), (80,.5), (76,.5), (71,.5), (68,1.5), (71,.25), (74,.25)]
]

# Six bars of pedal figures and arpeggios moving down through the scale.
# The bass and low horns hold the march steady under the soloist.
solo = [
    [81,76,84,76,83,76,81,76, 88,84,83,81,80,81,83,84],
    [86,79,83,79,86,79,88,79, 89,88,86,84,83,84,86,88],
    [89,84,81,77,72,77,81,84, 89,88,86,84,81,77,76,74],
    [76,80,83,86,88,86,83,80, 76,74,71,68,64,68,71,74],
    [77,76,74,69,74,77,81,86, 89,88,86,84,83,81,80,77],
    [76,80,83,86,89,86,83,80, 77,74,71,68,64,68,71,74]
]


def third_below(note, scale):
    lower = [p for p in range(note - 1, note - 7, -1) if p % 12 in scale]
    return lower[1]


def melody(bar, notes, harmonize=False):
    scale = [0, 2, 4, 5, 7, 9, 11]
    if progression[bar] in "aeE":
        scale[4] = 8
    if progression[bar] == "b":
        scale = [0, 3, 4, 6, 8, 9, 11]
    start = bar * 4
    pos = start
    for note, length in notes:
        accent = 1 if pos % 1 else 1.12
        play("lead", note, pos, length * .942, .142 * accent, .081, 1.64 if length >= 1 else .13)
        if harmonize:
            play("lead", third_below(note, scale), pos + .017, length * .91, .084, -.47)
        if (length >= .71 or pos % 1 == 0) and (bar < 12 or bar > 19):
            play("horn", note - 12, pos + .018, length * .89, .092, -.27)
        if bar in (12, 13, 14, 15, 18, 19):
            play("strings", note, pos, length * .88, .053, .43)
        pos += length
    assert pos == start + 4, bar


for i, notes in enumerate(march):
    melody(i + 4, notes, i >= 4)
for i, notes in enumerate(bridge):
    melody(i + 12, notes, i in (3, 4, 5, 6))
for i, notes in enumerate(solo):
    start = (i + 20) * 4
    for step, note in enumerate(notes):
        play("lead", note, start + step / 4, .224, .162 if step % 4 == 0 else .136, .16)
        if i >= 4:
            play("lead", note - (12 if i == 4 else 3), start + step / 4 + .018, .204, .064, -.48)
    for step, note in enumerate([
        [57, 64, 69], [67, 62, 59], [57, 60, 65], [64, 59, 56], [57, 62, 65], [68, 71, 64]
    ][i]):
        play("horn", note, start + (0, 1.5, 2)[step], (1.33, .35, 1.76)[step], .109, -.34)

# Return of the march with the brass in octaves
for i, notes in enumerate(march[:3]):
    melody(i + 26, notes, True)
melody(29, [(83, 1.5), (80, .5), (76, .5), (80, .5), (83, .5), (88, .5)], True)
for bar, key in enumerate(progression):
    start = bar * 4
    low, a, b, c = chords[key]
    broad = 12 <= bar < 16
    for idx, pitch in enumerate([a, b, c]):
        play("strings", pitch, start, 3.95, .052 if broad else .038, [-.65, .54, -.28][idx])
        if bar < 4 or broad or bar >= 26:
            play("strings", pitch + 12, start + .035, 3.89, .032, [.53, -.44, .72][idx])

    # High metallic notes thread through the sustained chords
    if bar < 20 or bar >= 26:
        fig = [a, b, c, b, a, c, b, a, b, c, a + 12, c, b, c, b, a]
        for step, pitch in enumerate(fig):
            if bar < 2 and step % 2:
                continue
            gain = .055 if bar < 4 or broad else .038
            play("bell", pitch + 12, start + step / 4, .63, gain, .58 if step < 8 else -.52)
    if bar < 4:
        play("bass", low, start, 3.83, .19)
        continue
    if bar in (4, 8, 12, 16, 20, 24, 26, 28):
        drum("crash", start, .137, .451 if bar % 8 else -.44)
    if bar in (4, 12, 26):
        drum("gong", start, .086, .18, 65.4 if bar == 12 else 55)
    rolling = bar in (7, 11, 15, 19, 23, 25, 29)
    roots = {"E": 40, "C": 48}.get(key, low + 12)
    # Two separately played rhythm parts, choked on the short notes
    if broad:
        rhythm = [(0, 1.34), (1.5, .32), (2, .82), (3, .43), (3.5, .33)]
    elif 20 <= bar < 26:
        rhythm = [(0, .54), (.75, .19), (1, .39), (1.5, .21), (1.75, .19),
                  (2, .57), (2.75, .17), (3, .32), (3.5, .25), (3.75, .18)]
    else:
        rhythm = [(0, .712), (.75, .19), (1, .271), (1.5, .451),
                  (2, .45), (2.5, .17), (2.75, .19), (3, .33), (3.5, .407)]
    for onset, length in rhythm:
        play("bass", low + (12 if onset in (1.75, 3.5) else 0), start + onset, length + .055, .173)
        for side in (-.82, .82):
            play("guitar", roots, start + onset + rng.uniform(0, .013), length, .171, side)
    if broad:
        pattern = [0, 3, 7, 10, 14]
    elif rolling:
        pattern = [0, 2, 3, 6, 8, 9, 10, 11, 13, 15]
    elif bar >= 20:
        pattern = [0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 14, 15]
    else:
        pattern = [0, 3, 6, 8, 10, 11, 14]
    for step in pattern:
        drum("kick", start + step / 4, .523 if step % 4 == 0 else .451)
    for step in ([8] if broad else [4, 12]):
        drum("snare", start + step / 4, .281, -.092)
    for step in range(0, 16, 2):
        drum("open" if step % 8 == 6 else "hat", start + step / 4, .093 if step % 4 == 0 else .063, .42)
    if rolling:
        for j, step in enumerate([10, 11, 13, 14, 15]):
            drum("tom", start + step / 4, .189, -.56 + .28 * j, [163, 153, 137, 110, 86][j])
    if bar in (19, 25, 29):
        drum("reverse", start + 4 - 1.21 / beat, .173)

# The procession passes under the water. A minor plagal gesture leads
# through E major to the open A, then the metallic harmonics linger.
for at, low, tones, top, length in [
    (120, 38, [57, 62, 65], 89, 1.46),
    (121.5, 28, [56, 59, 64], 88, .42),
    (122, 28, [56, 59, 64], 83, 1.51),
    (124, 33, [57, 60, 64, 69], 81, 3.56)
]:
    final = at == 124
    for i, note in enumerate(tones):
        play("horn", note, at, length, .076, -.42 + .267 * i)
        play("strings", note + 12, at, length + (1.36 if final else 0), .059, .54 - .33 * i)
        play("bell", note + 12, at + i * .106, 1.6, .081, .219)
    play("lead", top, at, length, .147, .098, 1.35 if final else 0)
    play("bass", low, at, length, .216)
    for side in (-.77, .77):
        play("guitar", low + 12, at, length, .104, side)
    drum("timp", at, .233, .213, 55 if final else 82.4)
    drum("kick", at, .408)
    drum("crash", at, .171, -.431)
drum("gong", 124, .19, -.11, 55)
for step, note in enumerate((81, 76, 72, 69, 64, 60, 57)):
    play("bell", note, 126.5 + step * .423, 1.54, .073 - step * .007, -.49 + step * .153)


def cabinet(bus, hz, gain):
    # Smooth the corners of each distorted waveform with a guitar speaker
    response = np.interp(np.fft.rfftfreq(len(bus), 1 / rate), hz, gain).astype(np.float32)
    for channel in (0, 1):
        bus[:, channel] = np.fft.irfft(np.fft.rfft(bus[:, channel]) * response, n=len(bus))


cabinet(guitars, [0, 62, 112, 350, 870, 1920, 2890, 4500, 6400, 8390],
        [0, .18, 1.18, .87, .64, 1.31, 1.26, .68, .087, 0])
cabinet(lead, [0, 125, 360, 770, 1240, 2310, 3170, 4850, 6300, 8800],
        [0, .33, 1, 1.07, .98, 1.03, .98, .59, .094, 0])
mix += guitars + lead + echo
hall += .124 * guitars + .53 * echo

# A cluster of early reflections, followed by a diffuse stereo decay
for offset, strength in [(.021, .274), (.036, .231), (.049, .211), (.071, .159), (.094, .141)]:
    lag = round(offset * rate)
    mix[lag:] += hall[:-lag, ::-1] * strength
size = 2 ** 22
for channel in (0, 1):
    time = np.arange(round(2.6 * rate), dtype=np.float32) / rate
    response = rng.normal(size=len(time)) * np.exp(-3.42 * time) * np.clip((time - .025) * 17, 0, 1)
    response = np.convolve(response, [.21, .58, .21])
    response *= .79 / np.sqrt(np.sum(response ** 2))
    wet = np.fft.irfft(np.fft.rfft(hall[:, channel], size) * np.fft.rfft(response, size), size)
    mix[:, channel] += wet[:len(mix)]

# Leave room for true peaks after MP3 encoding.
mix = .641 * np.tanh(mix * 1.011)
fade = round(rate * 1.32)
mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.3
destination = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "elephant-a.mp3"
destination.parent.mkdir(exist_ok=True, parents=True)
subprocess.run([
    "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "2",
    "-i", "-", "-metadata", "title=March of the Thunder Kings", "-codec:a", "libmp3lame",
    "-b:a", "192k", "-threads", "1", str(destination)
], input=mix.astype("<f4").tobytes(), check=True)
