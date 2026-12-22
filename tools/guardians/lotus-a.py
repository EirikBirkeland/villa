"""Gigue of the Devourer, in F-sharp minor. Run this file to render the MP3."""
from pathlib import Path
import subprocess
import numpy as np

rate = 44100
beat = 60 / 156  # dotted quarter
rng = np.random.default_rng(37291)
bus = np.zeros((round(49.1 * rate), 2), dtype=np.float32)
tau = 2 * np.pi
sin, exp = np.sin, np.exp


def play(at, duration, key, sound, gain, pan=0):
    i = round(at * beat * rate)
    length = duration * beat
    t = np.arange(min(len(bus) - i, round(length * rate))) / rate
    attack, decay = .003, .022
    f = 440 * 2 ** ((key - 69) / 12)
    x = tau * f * t
    if sound == 'solo':
        # A short pitch scoop followed by vibrato. Saturate the body,
        # leaving the pick and the upper harmonics uncompressed.
        x += .64 * exp(-55*t) + .72 * sin(tau*5.9*t) * np.minimum(1, 6*t)
        y = np.tanh(1.79*sin(x) + .89*sin(2*x+.31) + .53*sin(3*x+.37) + .37*sin(4*x-.09) + .25*sin(5*x+.43))
        y += .19 * sin(x*2.006) + .151 * sin(4*x + .57) + .118 * sin(5*x) + .118 * sin(x*.995)
        y += .22 * sin(6*x+.56) * exp(-32*t)
        y *= .54 + .36 * exp(-4*t)
        decay = .037
    elif sound == 'fiddle':
        x += .44 * sin(tau*5.39*t) * np.minimum(1, 5*t)
        y = sum((.73*sin(h*x+.1*h) + .55*sin(h*x*.9952+.12)) / h**.95 for h in range(1, 10))
        y *= (.74 + .26*exp(-10*t))
        attack = .015
        decay = .038
    elif sound == 'choir':
        x += .24 * sin(tau * 5.47 * t)
        y = sum((sin(x * d) + .6*sin(2*x*d) + .33*sin(3*x*d) + .19*sin(5*x*d))
                for d in [.994, 1.001, 1.007]) * .40
        attack = .107
        decay = .159
    elif sound == 'quill':
        # Two plucked courses with slightly stretched upper partials.
        y = sum(sin(x*h*(1 + .000113*h) + .37*h) * exp(-t*(4.6+1.73*h)) /
                h**.65 for h in range(1, 11))
        y += .37 * sin(x * 2.009) * exp(-t*7)
        attack = .0012
    elif sound == 'bell':
        y = sum(sin(r*x) * exp(-d*t) * g for r,d,g in (
            (1,1.65,.83), (2.003,2.2,.52), (2.93,3.1,.23), (4.05,3.8,.16), (5.22,7,.18)))
        decay = .15
    elif sound == 'bass':
        y = np.tanh(1.24*sin(x)+.51*sin(2*x)+.233*sin(3*x)+.19*sin(4*x+.21)*exp(-18*t))
        y *= .73+.27*exp(-t*13)
        decay = .012
    elif sound == 'chug':
        x *= 1 + pan * .0052
        bright = sum((sin(h*x) + .65*sin(h*1.499*x+.274)) / h for h in range(1, 9))
        y = np.tanh(1.82 * bright) * (.15 + .85*exp(-t*7.8))
        y = np.convolve(y, np.ones(10)/10, 'same')
    else:
        noise = rng.normal(size=len(t))
        attack = .001
        if sound == 'kick':
            y = sin(tau*(51*t+2.89*(1-exp(-53*t))))*exp(-14*t) + .19*noise*exp(-361*t)
        elif sound == 'drum':
            y = (sin(x+2.39*(1-exp(-55*t))) + .47*sin(1.56*x+.71) + .27*sin(2.47*x))*exp(-8.7*t)
            y += noise*.23*exp(-111*t)
        elif sound == 'snare':
            y = (sin(tau*184*t+1.8*(1-exp(-50*t)))*.76 + .49*noise) * exp(-t*17)
            y += .21*np.diff(noise, prepend=0)*exp(-t*11)
        else:
            high = np.diff(noise, prepend=0)
            wash = .48 * high + .16 * sin(tau*6764*t+.31*high) + .18*sin(tau*9210*t)
            if sound == 'rise':
                y = wash * exp((t-length)*2.7)
            else:
                y = wash * exp(-t*{'crash':3.87, 'hat':53, 'ride':15}[sound])
    y *= gain * np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / decay)
    bus[i:i+len(t)] += y[:, None] * [np.sqrt(1-pan), np.sqrt(1+pan)]


# Bass and the four pitches of the broken chord in the right hand.
chords = {
    'f': (30, 54, 57, 61, 66), 'd': (38, 54, 57, 62, 66),
    'b': (35, 54, 59, 62, 66), 'V': (37, 53, 56, 61, 65),
    '7': (37, 53, 56, 59, 65), 'a': (33, 52, 57, 61, 64),
    'e': (40, 52, 56, 59, 64), 'g': (32, 56, 59, 62, 68),
    'A': (33, 52, 55, 57, 61), 'D': (38, 50, 54, 57, 62),
    'B': (35, 51, 54, 59, 63), 's': (37, 54, 56, 61, 66)
}

# Durations after slashes count sixteenths in 6/8. The hook has a
# neighbouring G-sharp and E-sharp on either side of the tonic.
subject = [
    '78/3 81/2 80 77 78/2 73/3', '74/3 78/2 76 73 74/2 69/3',
    '71/2 73 74/2 76 78/2 74 71/3', '73/4 71 69 68 69 71 73 74 77',
    '78/3 81/2 80 77 78/2 85/3', '83/2 81 80/2 78 76/2 74 73/3',
    '71 74 78 83/2 81 80 78 77 74 73 71', '68/2 71 73/2 77 78 77 74 73 71 68',
]
episode = [
    '81/6 78/3 76/2 74', '73/3 76 78 80 81/4 80 78',
    '80/6 76/3 73/2 71', '69/4 71 73 76/2 74 73/2 69',
    '71/3 78/3 83/3 81/2 80', '78/4 76 74 73/3 78/3',
    '80/2 78 77/2 74 71/2 74 78/2 74', '77/6 80/2 83 85/3'
]
chase = [
    '78 73 69 66 69 73 78 80 81 78 80 81', '83 78 74 71 74 78 83 81 80 78 77 74',
    '80 76 71 68 71 76 80 81 83 80 81 83', '85 81 76 73 76 81 85 83 81 80 78 76',
    '86 81 78 74 78 81 86 85 83 81 80 78', '80 74 71 68 71 74 80 78 77 74 71 68',
    '73 78 81 85 81 78 73 78 81 85 81 78', '77 80 83 86 83 80 77 74 71 68 65 61'
]
bridge = [
    '66/3 69/2 68 65 66/2 61/3', '62/3 66/2 64 61 62/2 57/3',
    '59/3 62/2 61 58 59/2 66/3', '63/3 66/2 68 69 71/2 75/3',
    '76/2 71 68/2 71 76/2 78 80/3', '81/3 85/3 83/2 81 80/3',
    '83 81 78 74/3 78 80 81 83/3', '85/2 83 80/2 77 74 77 80 83 85 89'
]
answer = [
    '61/2 66 69/3 68/2 66 65/2 61', '62/3 66/2 69 74/3 73 71 69',
    '66/3 62/2 59 59/2 61 62/2 66', '68/2 69 71/2 73 77/3 71/3',
    '69/2 73 78/3 73/2 69 66/3', '71/3 74/2 73 71/2 68 64/3',
    '62/2 66 69/2 74 71/2 68 66/3', '65/3 68/2 71 73/3 71/2 68'
]


def line(start, phrase, sound, gain, pan, transpose=0, spacing=.0):
    step = 0
    for item in phrase.split():
        note, _, count = item.partition('/')
        count = int(count or '1')
        play(start+step/6, count/6+spacing, int(note)+transpose, sound,
             gain * (1 if step % 3 == 0 else .88), pan)
        step += count
    assert step == 12


def flourish(b, harmony, gain, bar, octave):
    figure = ([1,2,3,4,3,2,1,3,2,4,3,2], [4,3,2,1,2,3,4,2,1,2,3,4])[bar % 2]
    for k, degree in enumerate(figure):
        play(b+k/6, .94, harmony[degree]+octave, 'quill', gain*(.73 if k % 3 else 1), -.61)


def hit(at, power):
    play(at, 1.33, 0, 'kick', .425*power)
    play(at, 1.82, 35, 'drum', .282*power, -.12)
    play(at, 4.4, 0, 'crash', .163*power, -.34)


# 15-beat introduction. The inverted figure in the left hand accelerates
# into the dominant as the bud opens.
hit(0, .86)
for bar, chord in enumerate('fdfbgV7'):
    b = bar * 2
    h = chords[chord]
    flourish(b, h, .126, bar, 12)
    for j in [1,2,3]:
        play(b, 2.29, h[j], 'choir', .059 + .006 * bar, .47)
    play(b, 1.71, 30 if bar < 4 else 37, 'bass', .147)
    play(b, 2.82, h[4]+12, 'bell', .118, .48)
    play(b, 1.53, 30, 'drum', .25, -.38)
    if bar >= 3:
        play(b+1, 1.7, 37, 'drum', .29, .28)
        play(b+1.62, 1, 42, 'drum', .16, .42)
for j, note in enumerate([65,68,71,74,77,80,83,86,89]):
    play(12+j/3, .403, note, 'fiddle', .082 + j*.008, .28)
    play(12+j/3, .65, 0, 'snare', .051 + j*.021)
play(12, 3, 0, 'rise', .204, .11)

for section, (changes, lead) in enumerate([
        ('fdbVfed7', subject), ('fdb7fedV', subject),
        ('daeabdgV', episode), ('fbeAdgs7', chase),
        ('fdbBeadV', bridge), ('fdb7fedV', subject)]):
    for bar, chord in enumerate(changes):
        b = 15 + 16*section + bar*2
        h = chords[chord]
        drop = section == 4 and bar < 4
        final = section == 5
        if section == 3:
            line(b, lead[bar], 'solo', .168, .31, spacing=.022)
            line(b+.5, lead[bar], 'quill', .087, -.55, -12, .63)
        elif section == 4:
            line(b, lead[bar], 'fiddle', .169, -.23, spacing=.025)
            if bar >= 4:
                line(b, lead[bar], 'solo', .114, .26)
        else:
            line(b, lead[bar], 'solo', .218 if section == 2 else .195, .16, spacing=.026)
            if section in (1, 5):
                line(b, answer[bar], 'fiddle', .125, -.35, spacing=.048)
            if section == 2:
                line(b+.5, lead[bar], 'fiddle', .077, -.48, -12, .04)
            if final:
                line(b, lead[bar], 'quill', .084, .58, spacing=.55)
        if section != 3:
            flourish(b, h, .107 if drop else .063, bar, 12 if drop else 0)
        if section != 3 or bar >= 6:
            for j in (1,2,3):
                play(b, 2.25, h[j], 'choir', .092 if section == 2 else .047, .41)
        if not drop:
            for k in (0, 2, 4, 6, 8, 10):
                pitch = h[0] + (12 if k == 4 else 7 if k == 10 else 0)
                play(b+k/6, .336, pitch, 'bass', .189 if k % 6 == 0 else .164)
                if k in (0, 4, 6, 8, 10):
                    for pan in (-.78, .78):
                        play(b+k/6, .5 if k % 6 == 0 else .29, h[0]+12, 'chug', .135, pan)
                play(b+k/6, .76, 0, 'ride' if final or k == 4 else 'hat', .079, .57)
            if bar % 4 in [0,2]:
                play(b+.5, 1.1, 42, 'drum', .156, -.38)
                play(b+1.66, 1.2, 35, 'drum', .19, .43)
            if bar % 4 == 0:
                hit(b, .93)
            else:
                play(b, .9, 0, 'kick', .46)
            for k in ([3,4,8,9,10] if final or section == 3 else [4,8,10]):
                play(b+k/6, 1, 0, 'kick', .324 if k % 2 else .418)
            play(b+1, 1.22, 0, 'snare', .33, -.08)
            if bar % 4 == 3:
                for k, key in enumerate([47, 43, 40, 38, 35, 32]):
                    play(b+1+k/6, 1, key, 'drum', .201 + k*.022, .48-k*.18)
            elif bar % 2:
                play(b+.84, .51, 0, 'snare', .073, -.15)
        else:
            play(b, 1.6, h[0], 'bass', .18)
            play(b, 1.7, 32, 'drum', .325, -.38)
            play(b+1.33, 1.4, 40, 'drum', .244, .43)
            if bar == 3:
                play(b, 2, 0, 'rise', .19)

# The flower sinks. Four tutti blows, a descending scale and a final
# tonic with the third raised, held while the bells die away.
for j, chord in enumerate('fdgV'):
    b = 111 + j*2
    h = chords[chord]
    hit(b, 1.07 - .063*j)
    for k in h[1:]:
        play(b, 2.21, k, 'choir', .072, -.25)
    play(b, 1.81, h[0], 'bass', .193)
    play(b, 2.56, h[4]+12, 'bell', .151, .38)
    line(b, [
        '90/6 85/3 81/3', '86/6 81/3 78/3',
        '83/6 80/3 74/3', '77/3 74/3 71/3 68/3'
    ][j], 'solo', .174, .17)
    flourish(b, h, .09, j, 0)
for j, key in enumerate([65, 68, 71, 74, 77, 80]):
    play(119+j/6, .91, key, 'quill', .113, -.32)
hit(120, 1.22)
for j, key in enumerate([30,42,49,54,58,61,66,78]):
    play(120, 4.46, key, 'choir', .082, (j%3-1)*.39)
    play(120+j*.022, 6.78, key+12, 'bell', .095, (1-j%3)*.36)

# An early reflection from the opposite side of the room and a diffuse
# tail. Use the same room for all the instruments to keep the dance clear.
audio = bus.astype(np.float64)
for delay, amount in [(.024,.102), (.056,.077), (.192,.081)]:
    n = round(delay*rate)
    audio[n:] += amount * bus[:-n, ::-1]
nfft = 1 << (len(bus)+rate*2).bit_length()
rt = np.arange(rate*2)/rate
for channel in range(2):
    impulse = rng.normal(size=len(rt)) * exp(-4.21*rt) * np.minimum(1,rt*29)
    impulse = np.convolve(impulse, [.22,.39,.25,.14], 'same')
    impulse *= .218 / np.linalg.norm(impulse)
    tail = np.fft.irfft(np.fft.rfft(bus[:,1-channel], nfft) * np.fft.rfft(impulse, nfft))
    audio[:,channel] += tail[:len(bus)]
audio = .605 * np.tanh(audio * .92)
audio[-rate//2:] *= np.linspace(1, 0, rate//2)[:,None]
path = Path(__file__).resolve().parents[2] / 'sounds' / 'guardians' / 'lotus-a.mp3'
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(rate),
                '-ac', '2', '-i', '-', '-b:a', '192k', '-metadata', 'title=Gigue of the Devourer',
                str(path)], input=(audio*32767).astype('<i2').tobytes(), check=True)
