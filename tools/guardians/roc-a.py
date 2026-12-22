"""The Sun Has Talons. Run with Python, numpy and ffmpeg to render the Roc's score."""
import os
from pathlib import Path
import subprocess

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np

rate = 44100
beat = 60 / 164
tau = 2 * np.pi
rng = np.random.default_rng(3401)
path = Path(__file__).resolve().parents[2] / 'sounds/guardians/roc-a.mp3'

# Times in the score are quarter notes. Leave the echo of the last chord
# and cymbal in the recording after the Roc has gone under the water.
mix = np.zeros((round(49.1 * rate), 2), dtype=np.float32)
stage = np.zeros_like(mix)
solo = np.zeros_like(mix)
kit = np.zeros_like(mix)


def time(seconds, multiple=1):
    return np.arange(round(seconds * rate) * multiple) / (multiple * rate)


def add(bus, at, sound, gain, pan=0):
    i = round(at * beat * rate)
    length = min(len(sound), len(mix) - i)
    if length <= 0:
        return
    bus[i:i + length, 0] += sound[:length] * (gain * np.sqrt(1 - pan))
    bus[i:i + length, 1] += sound[:length] * (gain * np.sqrt(1 + pan))


def envelope(t, attack, release):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def frequency(pitch):
    return 440 * 2 ** ((pitch - 69) / 12)


def filter_sound(sound, response, multiple=1):
    size = 2 ** (len(sound) + 149).bit_length()
    below = np.fft.rfftfreq(size, 1 / (multiple * rate))
    return np.fft.irfft(np.fft.rfft(sound, size) * response(below))[:len(sound)]


def speaker(f):
    # Cabinet resonances and a steep fall above the presence peak.
    return np.interp(f, [0, 80, 140, 310, 710, 1060, 1880, 2600, 3600, 4800, 6500, 12000],
                     [0, .28, .62, .86, .91, 1.12, 1.24, .95, .67, .32, .03, 0])


def guitar(at, pitch, length, gain=.17, pan=.065, bend=0):
    # A bend gives the distance below the written pitch at the pick attack.
    # The left-hand vibrato arrives late on held notes. Short runs alternate
    # the pick direction and have only a little pitch movement.
    duration = length * beat
    t = time(duration + .045, 2)
    tremolo = np.sin(tau * (5.72 * t + .08 * np.sin(3 * t)))
    vibrato = np.clip((t - .078) * 6.8, 0, 1) * tremolo * .205
    slide = bend * (1 - np.minimum(1, t / min(.114, duration * .5))) ** 2
    tuning = rng.uniform(-.027, .027) + .095 * np.exp(-t * 80)
    phase = tau / (2 * rate) * np.cumsum(frequency(pitch + vibrato - slide + tuning))
    # High-pass the pick attack before overdrive, then blend in a
    # quieter octave doubling for the longer notes.
    angle = rng.uniform(.32, .56)
    voice = .71 * np.sin(phase) + .27 * np.sin(phase * 2.01 + .48)
    for n in range(2, 8):
        voice += 1.42 * np.sin(n * angle) * np.sin(n * phase + .26 * n) * np.exp(-t * n * .84) / n ** .77
    voice += .31 * rng.normal(size=len(t)) * np.exp(-t * 219)
    voice += .18 * np.sin(phase * 2.998 + .45) * np.exp(-t * 2.25)
    drive = np.tanh(voice * (3.42 + .62 * np.exp(-t * 6)) + .21)
    if pitch >= 72 and length >= .44 and pan > 0:
        drive += .41 * np.tanh(2.63 * np.sin(.501 * phase) +
                               1.29 * np.sin(phase + .4) + .51 * np.sin(phase * 1.5))
    attack = envelope(t, .0017, .053)
    body = .67 + .33 * np.exp(-t * 4.8)
    output = filter_sound(drive * attack * body, speaker, 2)
    add(solo, at, output[::2], gain * .87, pan)


def chord_guitar(at, key, length, gain, mute):
    # Double-tracked low power chords. Palm muting damps the upper notes
    # first and leaves a little of the low string resonating under the hand.
    for side in [-1, 1]:
        t = time(length * beat + .019, 2)
        f = frequency(key + .034 * side)
        z = tau * f * (t + .00022 * (1 - np.exp(-t * 65)))
        fifth = z * (1.5 - .0026 * side)
        decay = 6.4 if mute else 1.2
        pair = np.sin(z) + .37 * np.sin(z * 2) + .22 * np.sin(z * 3 + 1)
        pair += (.41 + .37 * np.exp(-t * 24)) * (np.sin(fifth) + .27 * np.sin(2 * fifth + .5))
        pair += .11 * np.sin(5 * z + .7 * side) + .21 * np.sin(4 * z + side)
        pair += rng.normal(size=len(t)) * .042 * np.exp(-t * 165)
        drive = np.tanh(pair * 2.4 * np.exp(-t * decay))
        body = drive * envelope(t, .002, .033) * np.exp(-t * decay * .52)
        sound = filter_sound(body, speaker, 2)[::2]
        add(mix, at + .007 * (1 + side), sound, gain * 1.42, .84 * side)


def bass(at, key, length, gain):
    t = time(length * beat)
    z = tau * frequency(key) * (t + .0013 * (1 - np.exp(-41 * t)))
    tone = np.tanh(1.29 * np.sin(z) + .41 * np.sin(z * 2 + .1) + .29 * np.sin(z * 3))
    tone += np.exp(-t * 26) * (.21 * np.sin(z * 5) + .18 * np.sin(z * 8))
    add(mix, at, tone * envelope(t, .003, .022), gain)


def keys(at, key, length, gain, pan, bell=False):
    t = time(length * beat)
    z = tau * frequency(key) * t
    if bell:
        sound = sum(volume * np.sin(z * n) * np.exp(-t * (.92 + n * .72))
                    for volume, n in [(1, 1), (.31, 2.006), (.27, 2.703), (.13, 4.918), (.12, 6.262)])
    else:
        sound = sum(np.cos((n + .00027 * n * n) * z) * np.exp(-t * (3.4 + n * 2.05)) / n ** .72
                    for n in range(1, 10))
    add(stage, at, sound * envelope(t, .0016, .068), gain, pan)


def strings(at, key, length, gain, pan, short=False):
    t = time(length * beat)
    f = frequency(key)
    tone = np.zeros(len(t))
    for semitones in [-.07, .013, .082]:
        phase = tau * (frequency(key + semitones) * t + rng.random())
        phase += .028 * f / 440 * np.sin(tau * t * rng.uniform(4.88, 5.96) + rng.random())
        tone += sum(np.sin(n * phase) * n ** -.93 for n in range(1, 8))
    bow = envelope(t, .017 if short else .103, .06 if short else .17)
    tone *= np.exp(-t * 7.2) if short else .88 - .12 * np.cos(t * 7.4)
    add(stage, at, tone * bow, gain * .51, pan)


def brass(at, key, length, gain, pan):
    t = time(length * beat)
    z = tau * frequency(key) * (t - .00041 * (1 - np.exp(-68 * t)))
    attack = np.minimum(1, t / .048)
    colour = .45 + .39 * np.exp(-t * 2.7)
    voice = np.sin(z + attack * colour * np.sin(z * 1.001))
    voice += .64 * np.sin(z * .997 + .24 * np.sin(z * 3 + 1))
    add(stage, at, voice * envelope(t, .021, .087), gain, pan)


def noise(t, frequencies, levels):
    dry = rng.normal(size=len(t))
    return filter_sound(dry, lambda f: np.interp(f, frequencies, levels))


# Drum samples are made here and reused as a small kit. The two crashes
# have separate sets of partials, so their tails make a wide stereo image.
samples = {}
t = time(.386)
samples['kick'] = (np.sin(tau * (49 * t + 2.6 * (1 - np.exp(-45 * t)))) * np.exp(-t * 12.7)
                   + .49 * np.sin(tau * 128 * t) * np.exp(-t * 52)
                   + .78 * noise(t, [0, 950, 3200, 9200, 14800], [0, .11, 1, .32, 0]) * np.exp(-t * 328))
samples['kick'] *= envelope(t, .0008, .034)
t = time(.48)
shell = np.sin(tau * (175 * t + .74 * (1 - np.exp(-72 * t)))) + .54 * np.sin(tau * 326 * t)
samples['snare'] = (shell * np.exp(-t * 22) * .85
                    + noise(t, [0, 350, 930, 2150, 4500, 12000, 18000],
                            [0, .08, .85, 1, .82, .42, 0]) * np.exp(-t * 13) * 1.09)
samples['snare'] *= envelope(t, .0009, .079)
for j in range(3):
    t = time(.69)
    samples[j] = (np.sin(tau * (t * (129 - j * 26) + .86 * (1 - np.exp(-38 * t))))
                  + .34 * np.sin(tau * t * (225 - j * 26)) + .26 * rng.normal(size=len(t)) * np.exp(-t * 96))
    samples[j] *= envelope(t, .0013, .086) * np.exp(-t * 8.3)
for label, decay in [('hat', 47), ('open', 11), ('ride', 6), ('crash', 2.9), ('china', 2.55)]:
    t = time(7 / decay)
    metal = noise(t, [0, 1300, 4200, 7600, 11300, 17000, 21000], [0, .02, .44, 1, .85, .23, 0])
    partials = rng.uniform(2530, 10500, 11)
    if label == 'ride':
        partials[:3] = [2880, 3287, 4511]
    body = sum(np.sin(tau * pitch * t + rng.random()) for pitch in partials)
    samples[label] = (metal + (.114 if label == 'ride' else .044) * body) * np.exp(-decay * t)
    samples[label] *= envelope(t, .003, .046)


def drum(at, name, gain, pan=0):
    add(kit, at, samples[name], gain, pan)


def splash(at, gain=.164):
    drum(at, 'crash', gain, -.67)
    drum(at + .01, 'china', gain * .8, .63)


def fill(at, rows):
    for j, drum_name in enumerate(rows):
        if drum_name == '-':
            continue
        if drum_name == 's':
            drum(at + j / 4, 'snare', .31 if j % 2 == 0 else .209, -.08)
        else:
            drum(at + j / 4, int(drum_name), .36 if j % 2 == 0 else .282, (1 - int(drum_name)) * .42)


# Bass, guitar root and upper string voicing. The inversions carry the
# descending bass through the relative major and back to B dominant.
chords = {
    'Em': (28, 40, (55, 59, 64)), 'D/E': (28, 40, (54, 57, 62)),
    'C/E': (28, 40, (55, 60, 64)), 'B7': (35, 47, (54, 57, 63)),
    'C': (36, 48, (55, 60, 64)), 'D': (38, 50, (54, 57, 62)),
    'G': (31, 43, (55, 59, 62)), 'Am': (33, 45, (57, 60, 64)),
    'F#ø': (30, 42, (52, 57, 60, 66)), 'D/F#': (30, 50, (57, 62, 66)),
    'D#°': (39, 51, (54, 57, 60, 63)), 'C#°': (37, 49, (52, 55, 58, 61)),
    'Em/B': (35, 40, (55, 59, 64)), 'B7b9': (35, 47, (54, 57, 60, 63)),
    'E': (28, 40, (56, 59, 64)), 'B/D#': (39, 47, (54, 59, 63)),
    'C#m': (37, 49, (56, 61, 64)), 'A': (33, 45, (57, 61, 64)),
    'E/G#': (32, 40, (56, 59, 64)), 'F#m': (30, 42, (54, 57, 61))
}
harmony = [
    'Em', 'D/E', 'C/E', 'B7',
    'Em', 'B7', 'C', 'D', 'G', 'Am', 'F#ø', 'B7',
    'G', 'D/F#', 'Em', 'C D', 'Em D#°', 'D C#°',
    'Am', 'Em/B', 'F#ø', 'B7b9',
    'E', 'B/D#', 'C#m', 'A', 'E/G#', 'F#m', 'B7',
    'C#m', 'Am', 'B7 E'
]


def rhythm(bar, start, name, count):
    low, key, upper = chords[name]
    b = bar * 4 + start
    for i, note in enumerate(upper):
        legato = bar < 4 or 12 <= bar <= 15 or bar >= 22
        strings(b, note, count + .24, .042 if legato else .028, [-.63, .49, -.27, .27][i])
        if 22 <= bar < 29:
            brass(b, note, min(count, 2.4), .026, (.36, -.36, .17)[i])
    if bar < 4:
        bass(b, low, 3.93, .151)
        for i in range(16):
            arpeggio = [0, 1, 2, 1, 0, 2, 1, 2]
            note = upper[arpeggio[i % 8]] + (12 if i % 8 < 4 else 24)
            keys(b + i / 4, note, 1.38, .073 if i % 4 == 0 else .049, -.5 if i % 4 < 2 else .46)
        for i in (0, 1.5, 3):
            for v in upper[:2]:
                strings(b + i, v - 12, .64, .128, .28 if v == upper[0] else -.24, True)
        return
    if bar < 12 or 18 <= bar < 22:
        beats = [0, 2, 3, 4, 6, 8, 10, 11, 12, 14]
        if bar % 2:
            beats = [0, 2, 4, 6, 7, 8, 10, 12, 14, 15]
    elif bar < 29:
        beats = [0, 3, 6, 8, 11, 14] if count == 4 else [0, 3, 6]
    else:
        beats = [0, 3, 6, 8, 12] if bar == 29 else ([0, 8] if bar == 30 else [0])
    if bar in (11, 21, 28):
        beats = [i for i in beats if i < 12]
    for index, step in enumerate(beats):
        position = b + step / 4
        until = (beats[index + 1] - step) / 4 if index + 1 < len(beats) else count - step / 4
        muted = until <= .5 and (step % 8 != 0)
        length = min(until * (.73 if muted else .94), .84 if bar < 29 else 2.1)
        if name not in ('D#°', 'C#°', 'F#ø'):
            chord_guitar(position, key, length, .102 if muted else .112, muted)
        else:
            for pitch in upper[:2]:
                strings(position, pitch - 12, length, .125, -.45 if pitch == upper[0] else .43, True)
        bass(position, low + (12 if step in (6, 11) else 0), .93 * until, .208 if muted else .23)
    for i in range(count * 4):
        if 18 <= bar < 22 or (bar >= 29 and i % 2):
            continue
        k = upper[[0, 1, 2, 1, 2, 1, 0, 2][i % 8]]
        if bar in (12, 13, 14, 15, 22, 23, 24, 25, 26, 27, 30):
            keys(b + i / 4, k + (24 if i % 8 == 4 else 12), .91, .039, -.51 if i % 8 < 4 else .51)
        elif i % 2 == 0:
            strings(b + i / 4, k, .46, .059, -.48 if i % 4 else .41, True)


def drums(bar):
    b = bar * 4
    if bar in (0, 2, 4, 8, 12, 16, 18, 22, 26, 29):
        splash(b, .14 if bar < 4 else .191)
    if bar < 4:
        for offset in (0, 1.5, 3):
            drum(b + offset, 'kick', .39)
            drum(b + offset, 2, .21, -.2)
        if bar == 2:
            fill(b + 2, 's--s01-2')
        if bar == 3:
            fill(b, 's-0-s-1-s0s1ss22')
        return
    if bar >= 29:
        for step in ([0, 3, 6, 8, 12] if bar == 29 else [0, 8]):
            drum(b + step / 4, 'kick', .46)
            drum(b + step / 4, 2, .23, .24)
        if bar == 29:
            fill(b + 2, 's0-1s-22')
        return
    rapid = 18 <= bar < 22
    if rapid:
        kicks = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15]
    elif 12 <= bar <= 17 or 22 <= bar < 29:
        kicks = [0, 3, 6, 8, 10, 11, 14]
    else:
        kicks = [0, 2, 3, 6, 8, 10, 11, 14] if bar % 2 == 0 else [0, 3, 6, 7, 8, 10, 13, 14]
    filling = bar in (7, 11, 15, 17, 21, 25, 28)
    for step in kicks:
        if step < 12 or not filling:
            drum(b + step / 4, 'kick', .48 if step % 2 == 0 else .35)
    for step in [4, 12]:
        if step == 12 and filling:
            continue
        drum(b + step / 4, 'snare', .302, -.11)
    for step in range(0, 16, 2):
        cymbal = 'ride' if bar >= 12 else 'open' if step % 8 == 6 else 'hat'
        drum(b + step / 4, cymbal, .081 if step % 4 == 0 else .052, .42)
    if filling:
        fill(b + 3, {7: 'ss01', 11: 's012', 15: '00s2', 17: 's0s1', 21: 'ss02', 25: 's-12', 28: 'ss21'}[bar])


for bar, symbols in enumerate(harmony):
    names = symbols.split()
    span = 4 // len(names)
    for index, name in enumerate(names):
        rhythm(bar, index * span, name, span)
    drums(bar)


def phrase(at, notes, gain=.177, harmony_notes=None):
    """Each tuple is a note, a length in sixteenths, and an optional bend."""
    offset = 0
    for i, (pitch, units, *bend) in enumerate(notes):
        if pitch:
            level = gain * (.87 if units == 1 else 1)
            guitar(at + offset / 4, pitch, units / 4, level, .11, *bend)
            if harmony_notes and harmony_notes[i]:
                guitar(at + offset / 4 + .018, harmony_notes[i], units / 4, level * .55, -.49, *bend)
        offset += units
    assert offset == 16, at


def run(at, keys, step=1/4, gain=.151):
    for i, key in enumerate(keys):
        guitar(at + step * i, key, step, gain * (1 if i % 3 == 0 else .89), -.22 if i % 12 < 6 else .22)


# Bells over an E pedal. The brass anticipates the dotted leap that opens
# the first statement of the guitar melody on the fourth bar line.
for at, note in [(0, 88), (1.5, 83), (4, 86), (5.5, 81), (8, 84), (9.5, 79), (12, 87)]:
    keys(at, note, 3.6, .104, -.14, True)
for at, note, length in [(0, 52, 3), (4, 54, 3), (8, 64, 1.5), (9.5, 55, .5), (10, 67, 2),
                         (12, 66, 1.5), (13.5, 59, .5), (14, 63, 2)]:
    brass(at, note, length, .11, .14)
run(14, [59, 63, 66, 69, 72, 75, 78, 75], gain=.129)
for point in [16, 48, 88, 126]:
    add(stage, point - len(samples['crash']) / (beat * rate), samples['crash'][::-1], .145, -.28)

# A rising fifth answered a third below, then sequenced through the circle.
phrase(16, [(76, 6, 2), (71, 2), (83, 4, 1.7), (79, 2), (78, 2)])
phrase(20, [(75, 3), (71, 1), (78, 2), (81, 2), (78, 3), (75, 1), (71, 2), (69, 2)])
phrase(24, [(72, 6, 1), (67, 2), (79, 4, 1.4), (76, 2), (74, 2)])
phrase(28, [(74, 3), (69, 1), (78, 2), (81, 2), (86, 4, 1), (84, 2), (81, 2)])
phrase(32, [(83, 5, 1), (81, 1), (79, 2), (74, 3), (76, 1), (79, 2), (83, 2)], .166,
       [79, 78, 76, 71, 72, 76, 79])
phrase(36, [(84, 5, 1.5), (83, 1), (81, 2), (76, 3), (78, 1), (81, 2), (84, 2)], .166,
       [81, 79, 78, 72, 74, 78, 81])
phrase(40, [(88, 4, 2), (84, 2), (81, 2), (78, 2), (76, 1), (78, 1), (72, 2), (69, 2)])
run(44, [71, 75, 78, 81, 83, 81, 78, 75, 71, 69, 66, 63, 66, 69, 71, 75])

# The relative major opens the melody out over longer phrases.
phrase(48, [(79, 6, 2), (74, 2), (86, 6, 2), (83, 2)], .171, [74, 71, 79, 79])
phrase(52, [(81, 8, 1), (78, 3), (79, 1), (81, 2), (86, 2)], .17, [78, 74, 76, 78, 81])
phrase(56, [(83, 3), (79, 1), (76, 2), (83, 2), (88, 6, 2), (86, 2)], .17, [79, 76, 71, 79, 83, 81])
phrase(60, [(84, 4), (79, 2), (76, 2), (78, 4), (81, 2), (86, 2)], .17, [79, 76, 72, 74, 78, 81])
for i, line in enumerate([[67, 71, 74, 79], [69, 66, 62, 69], [67, 71, 76, 79], [72, 76, 74, 69]]):
    for j, key in enumerate(line):
        strings(48 + i * 4 + j, key, 1.06, .058, -.52)

# Four chromatic bass steps. The harpsichord answers the lead before
# the two voices trade six-note sweeps in the last two bars.
for i, phrase_notes in enumerate([[88, 83, 79, 76], [87, 81, 78, 75], [86, 81, 78, 74], [85, 79, 76, 73]]):
    start = 64 + 2 * i
    guitar(start, phrase_notes[0], 1.28, .168, .29, .7)
    brass(start, phrase_notes[0] - 12, 1.34, .082, -.26)
    for j, key in enumerate(phrase_notes):
        keys(start + 1 + j / 4, key, 1.15, .12, -.48)
    for j, key in enumerate(phrase_notes[::-1]):
        keys(start + j / 4, key - 12, .85, .089, .49)
run(72, [69, 72, 76, 81, 84, 81, 76, 72, 69, 72, 76, 81,
         84, 88, 84, 81, 76, 72, 69, 72, 76, 81, 84, 88], 1/6)
run(76, [83, 79, 76, 71, 76, 79, 83, 88, 86, 83, 79, 76, 71, 67, 64, 67])
run(80, [66, 69, 72, 76, 78, 76, 72, 69, 66, 69, 72, 76,
         78, 81, 78, 76, 72, 69, 66, 69, 72, 76, 78, 81], 1/6)
run(84, [75, 78, 81, 84, 87, 84, 81, 78, 75, 72, 71, 69, 66, 63, 59, 71])

# Return in E major. G sharp, C sharp and D sharp now ring in the high
# harmony. The final cadence detours through the minor subdominant.
phrase(88, [(76, 6, 2), (71, 2), (83, 4, 2), (80, 2), (78, 2)], .177, [71, 68, 80, 76, 75])
phrase(92, [(75, 3), (71, 1), (78, 2), (83, 2), (87, 4, 1), (85, 2), (83, 2)], .168,
       [71, 68, 75, 78, 83, 81, 80])
phrase(96, [(85, 6, 2), (80, 2), (88, 4, 1.8), (87, 2), (83, 2)], .169, [80, 76, 85, 83, 80])
phrase(100, [(81, 3), (76, 1), (85, 2), (88, 2), (85, 4), (81, 2), (76, 2)], .171,
       [76, 73, 81, 85, 81, 78, 73])
phrase(104, [(80, 5, 1.2), (78, 1), (76, 2), (83, 3), (85, 1), (87, 2), (88, 2)], .174,
       [76, 75, 71, 80, 81, 83, 85])
phrase(108, [(90, 6, 2), (85, 2), (81, 4, .8), (78, 2), (76, 2)], .173, [85, 81, 78, 73, 73])
phrase(112, [(75, 2), (78, 2), (81, 2), (83, 2), (87, 4, 2), (88, 1), (87, 1), (85, 1), (83, 1)],
       .175, [71, 75, 78, 80, 83, 85, 83, 81, 80])
phrase(116, [(88, 3, 1), (85, 3), (80, 2), (76, 4), (73, 4)], .165, [85, 80, 76, 73, 68])
phrase(120, [(72, 6), (69, 2), (81, 4, 1), (79, 2), (76, 2)], .139)
guitar(124, 75, 1.85, .14, .19, .5)
guitar(126, 76, 3.95, .157, .03, .74)
guitar(126, 71, 3.52, .082, -.37)
splash(126, .204)
for i, note in enumerate([40, 47, 52, 56, 59, 64, 71, 76, 83, 88]):
    keys(126 + .132 * i, note, 6.35, .102 if i < 8 else .071, (-1) ** i * .54, True)
    if i < 7:
        strings(126, note, 5.27, .048, (-1) ** i * .61)


def echo(bus, taps):
    for delay, strength in taps:
        samples_late = round(delay * rate)
        mix[samples_late:] += strength * bus[:-samples_late, ::-1]


# A dotted eighth echo on the guitar, a smaller room for the snare and
# a wider stage for the strings. Keep the bass and kick in the centre.
echo(solo, [(.017, .15), (.043, .092), (beat * .75, .21), (beat * 1.5, .097), (beat * 2.25, .053)])
echo(kit, [(.041, .061), (.059, .046), (.077, .028)])
echo(stage, [(.025, .138), (.054, .119), (.101, .09), (.149, .071), (.24, .045), (.31, .03)])
mix += solo + stage + kit
for j in range(15):
    delay = int((.065 + j * .039 + rng.uniform(-.013, .013)) * rate)
    gain = .034 * np.exp(-j * .16)
    mix[delay:] += (solo[:-delay, ::-1] + stage[:-delay, ::-1]) * gain
mix = .755 * np.tanh(mix * .832)
mix[-2 * rate:] *= np.cos(np.linspace(0, np.pi / 2, 2 * rate))[:, None] ** 2
assert np.all(np.isfinite(mix))
path.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-threads', '1', '-filter_threads', '1',
                '-f', 'f32le', '-ar', str(rate), '-ac', '2', '-i', '-',
                '-af', 'highpass=f=25:p=2', '-c:a', 'libmp3lame', '-b:a', '192k', '-metadata', 'title=The Sun Has Talons',
                '-threads', '1', str(path)], input=mix.astype('<f4').tobytes(), check=True)
