"""The Thirteenth Stroke, in E minor. Run with Python, numpy and ffmpeg."""
import os
import subprocess
from pathlib import Path

os.environ["OPENBLAS_NUM_THREADS"] = os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np

rate = 44100
duration = 49.1
step = 60 / (168 * 4)           # sixteenth notes
turn = 2 * np.pi
rng = np.random.default_rng(1732)
size = round(rate * duration)
stems = {k: np.zeros((size, 2), dtype=np.float32)
         for k in ("lead", "organ", "riff", "bass", "drums", "bells")}
sine = np.sin


def voice(track, at, samples, pan=0, level=1):
    start = round(at * step * rate)
    y = samples[:size-start]
    stems[track][start:start+len(y)] += y[:, None] * level * np.sqrt([1-pan, 1+pan])


def seconds(length):
    return np.arange(int(length * rate)) / rate


def envelope(t, attack=.002, release=.022):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1]-t) / release)


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def smooth(y, w):
    return np.convolve(y, np.ones(w)/w, mode='same')


def guitar(at, note, n, level=.186, pan=.08, bend=0, harmony=False):
    """Pick position, wound string overtones and an overdriven cabinet."""
    t = seconds(n * step + .029)
    held = np.clip((t - .057) * 6, 0, 1)
    vibrato = (.217 if harmony else .266) * held * sine(turn*(5.56+pan*.35)*t)
    frets = vibrato + .058*np.exp(-65*t) - bend*np.exp(-t*26)
    a = turn * pitch(note) * np.cumsum(2 ** (frets/12)) / rate
    contact = .169 + .007 * sine(at*.49)
    pickups = sum(sine(a*h*(1+.000042*h*h) + .029*h) * np.sin(contact*np.pi*h)
                  * np.exp(-t*.137*h*h) / h**1.03 for h in range(1, 11))
    pick = rng.normal(size=len(t)) * .092 * np.exp(-157*t)
    y = np.tanh(2.83*pickups + .47*sine(a*1.002+.23) + pick)
    y = .8*smooth(y, 7) + .28*smooth(y, 12) - .14*smooth(y, 31)
    y *= (1 + .12*np.exp(-42*t)) * np.exp(-t*.34) * envelope(t, .0025, .033)
    voice("lead", at, y, pan, level)


def riff(at, note, n, accent=1, muted=False):
    for side in (-1, 1):
        t = seconds(n*step+.018)
        a = turn*pitch(note)*(1+.0027*side)*(t+.00029*(1-np.exp(-139*t)))
        y = np.zeros_like(t)
        for ratio, amp in ((1, 1), (1.498, .72), (2.008, .41)):
            string = sum(sine(a*ratio*h+.026*h*side) * np.sin(.81*h)
                         * np.exp(-t*h*.86) / h**.84 for h in range(1, 9))
            y += amp*string
        y = np.tanh(3.25*y + .12*rng.normal(size=len(t))*np.exp(-160*t))
        y = smooth(y, 12) + .24*smooth(y, 7) - .37*smooth(y, 76)
        y *= envelope(t, .002, .024) * np.exp(-t*(10.4 if muted else 1.65))
        voice("riff", at+.026*(1+side), y, .76*side, .108*accent)


def bass(at, note, n, level=.19):
    t = seconds(n*step+.024)
    a = turn*pitch(note)*(t+.00037*(1-np.exp(-73*t)))
    y = np.tanh(1.64*sine(a)+.48*sine(2*a)+.32*sine(3*a+.3)+.27*sine(5*a)*np.exp(-16*t))
    voice("bass", at, y*envelope(t)*np.exp(-1.2*t), 0, level)


def pipe(at, note, n, level=.055, pan=0, stops=False):
    t = seconds(n*step+.086)
    a = turn*pitch(note)*(1+.0016*pan)*t
    y = sine(a+.11*sine(turn*5.27*t)) + .473*sine(2.003*a) + .232*sine(3.006*a)
    y += .125*sine(4*a+.6) + .092*sine(6.001*a)
    if stops:
        y += .33*sine(1.0016*a) + .265*sine(2.993*a) + .14*sine(8.01*a)
    y *= envelope(t, .015 if stops else .035, .088) * (.925+.075*sine(turn*5.13*t))
    voice("organ", at, y, pan, level)


def strings(at, note, n, pan, level):
    t = seconds(n*step+.17)
    a = turn*pitch(note)*t+.089*sine(turn*4.7*t)
    y = sum(sine(a*h*k+.33*h)/h for h in range(1, 9) for k in (.994, 1.005))
    y *= envelope(t, .135, .174)*(.42+.074*sine(t*turn*2.8))
    voice("organ", at, y, pan, level)


def chime(at, note, level, pan=0):
    t = seconds(3.7)
    a = turn*pitch(note)*t
    partials = [(1, 1, 1.08), (2.001, .61, 1.77), (2.416, .26, 2.66),
                (3.012, .208, 2.23), (4.073, .29, 2.96), (5.36, .27, 3.61),
                (6.69, .16, 5.08), (8.87, .094, 5.5), (11.98, .075, 7)]
    y = sum(amp*sine(a*k)*np.exp(-decay*t) for k, amp, decay in partials)
    y += .31*sine(a*.499+.08)*np.exp(-2*t)
    voice("bells", at, y*envelope(t, .0013, .3), pan, level)


def clock(at, high, level):
    t = seconds(.122)
    y = sum(sine(turn*t*f*(1.13 if high else .87))*np.exp(-d*t)
            for f, d in [(1124, 155), (1860, 110), (3139, 209), (5819, 139)])
    y += rng.normal(size=len(t))*np.exp(-227*t)
    voice("bells", at, y*envelope(t, .0006), -.49 if high else .49, level)


def kick(at, level=1):
    t = seconds(.37)
    y = sine(turn*(49*t+1.36*(1-np.exp(-93*t))+1.86*(1-np.exp(-17*t))))
    y = np.tanh(1.43*y) * np.exp(-12.4*t)
    y += .32*rng.normal(size=len(t))*np.exp(-287*t)
    y += .32*sine(turn*2011*t)*np.exp(-211*t)
    voice("drums", at, y*envelope(t, .0008), 0, .512*level)


def tom(at, note, pan, level):
    t = seconds(.53)
    a = turn*pitch(note)*(t+.0072*(1-np.exp(-20*t)))
    y = (sine(a)+.37*sine(1.61*a)+rng.normal(size=len(t))*.169)*np.exp(-t*9.4)
    voice("drums", at, y*envelope(t), pan, .331*level)


def snare(at, level=1):
    t = seconds(.385)
    noise = rng.normal(size=len(t))
    body = .97*sine(turn*(173*t+.694*(1-np.exp(-72*t))))+.39*sine(turn*321*t)
    shell = .395*noise+.77*smooth(noise, 4)-.89*smooth(noise, 23)
    y = body*np.exp(-21*t)+shell*(np.exp(-17*t)+.46*np.exp(-10*t))
    voice("drums", at, y*envelope(t, .0011), -.09, .299*level)


def brass(at, level, pan, decay):
    t = seconds(min(1.84, 7/decay))
    noise = rng.normal(size=len(t))
    y = noise - smooth(noise, 7)
    y += .72*(smooth(noise, 4)-smooth(noise, 9))
    y += .106*sum(sine(turn*f*t+.75*sine(178*t)) for f in [4237, 5241, 5359, 7168])
    voice("drums", at, y*envelope(t, .0015)*np.exp(-decay*t), pan, .84*level)


# Bass note and three upper parts. C to D opens into relative G major midway.
E = (28, 55, 59, 64)
C = (36, 55, 60, 64)
A = (33, 57, 60, 64)
B = (35, 54, 59, 63)
D = (38, 54, 57, 62)
G = (31, 55, 59, 62)
Fdim = (30, 54, 57, 60)
progression = [
    E, (28, 55,60,64), (28, 54,57,60), B,
    E, C, A, B, E, (38, 55,59,62), C, B,
    C, D, (35,54,59,62), E, A, D, G, B,
    E, A, D, G, C, Fdim, B, B,
    E, C, A, B, (28,56,59,64)
]
# The first phrase jumps from the tonic down a fourth and back up a sixth.
# Sixteenth counts control the breathing room before the answering phrase.
theme = [
    [(76,5), (71,1), (76,2), (79,3), (78,1), (75,2), (76,2)],
    [(79,6), (83,2), (81,2), (79,1), (78,1), (76,4)],
    [(72,3), (76,1), (81,4), (79,3), (78,1), (76,2), (72,2)],
    [(75,6), (71,2), (66,2), (69,2), (71,2), (75,2)],
    [(76,5), (71,1), (76,2), (79,3), (81,1), (83,4)],
    [(86,4), (83,2), (81,2), (79,3), (78,1), (79,2), (74,2)],
    [(76,3), (72,1), (67,2), (72,2), (76,2), (79,2), (84,3), (83,1)],
    [(81,3), (78,1), (75,2), (71,2), (75,4), (78,2), (83,2)]
]
answer = [
    [(84,6), (83,2), (79,4), (76,4)],
    [(81,4), (78,3), (74,1), (81,6), (79,1), (78,1)],
    [(78,3), (74,1), (71,2), (74,2), (78,3), (79,1), (81,2), (78,2)],
    [(79,8), (76,5), (71,1), (74,1), (76,1)],
    [(81,5), (76,1), (72,2), (69,4), (72,2), (76,2)],
    [(78,4), (81,4), (86,5), (84,1), (83,2)],
    [(83,5), (79,1), (74,2), (79,4), (81,2), (83,2)],
    [(84,3), (83,1), (81,2), (78,2), (75,5), (71,1), (72,1), (75,1)]
]
solo = [
    [76,71,67,71,76,79,83,79,76,71,67,71,76,78,79,83],
    [84,81,76,72,69,72,76,81,84,83,81,79,78,76,74,72],
    [74,69,66,69,74,78,81,78,74,69,66,69,74,76,78,81],
    [83,79,74,71,67,71,74,79,83,82,83,86,83,81,79,78],
    [76,79,84,79,81,79,78,76,72,76,79,76,78,76,74,72],
    [69,72,78,81,78,72,69,66,63,66,69,72,75,78,81,84],
    [87,84,81,78,84,81,78,75,81,78,75,72,78,75,72,69]
]


def sing(bar, row, harmony=False, pipes=False):
    assert sum(n for _, n in row) == 16
    place = bar * 16
    for i, (note, n) in enumerate(row):
        if note:
            if pipes:
                pipe(place, note-12, n, .107, -.16, True)
                pipe(place, note, n, .074, .23)
            else:
                guitar(place, note, n, bend=(1.3 if i == 0 and n >= 4 else 0))
            if harmony:
                scale = (0, 3, 4, 6, 7, 9, 11) if bar in [7, 11, 19, 31] else (0, 2, 4, 6, 7, 9, 11)
                lower = max(k for k in range(note-6, note-2) if k%12 in scale)
                guitar(place+.028, lower, n, .094, -.41, 0, True)
        place += n


for j, row in enumerate(theme):
    sing(4+j, row, harmony=j in (2, 5, 6, 7))
for j, row in enumerate(answer):
    sing(12+j, row, harmony=j in (6, 7), pipes=j<4)
for j, run in enumerate(solo):
    sing(20+j, [(note, 1) for note in run], harmony=j==6)
sing(27, [(71, 3), (75, 1), (78, 2), (83, 2), (87, 4), (0, 2), (71, 1), (75, 1)])
for j, row in enumerate(theme[:3]):
    sing(28+j, row, harmony=True)
sing(31, [(75,3), (71,1), (75,2), (78,2), (81,3), (84,1), (83,4)], harmony=True)
guitar(512, 88, 17, .162, .1, 1.84)
guitar(512, 80, 16, .108, -.27, .75)

for bar, (root, low, mid, high) in enumerate(progression):
    base = 16 * bar
    last = bar == 32
    half = 12 <= bar < 16
    intro = bar < 4
    change = bar in (3,7,11,15,19,23,27,31)
    for j, note in enumerate((low,mid,high)):
        side = (-.59,.47,-.23)[j]
        pipe(base, note, 19 if last else 15.72, .076 if intro or last else .044, side, intro or half or last)
        strings(base, note+12, 20 if last else 16, -side, .041 if bar>=12 else .025)
    if last:
        for note in (40,47,64,71,76):
            pipe(base, note, 21, .069, rng.uniform(-.4,.4), True)
        chime(base, 64, .198, -.21)
        chime(base+4, 71, .115, .36)
        kick(base, 1.38)
        tom(base, 35, -.26, .95)
        riff(base, 40, 17, 1.25)
        bass(base, root, 20, .264)
        brass(base, .115, .36, 2.7)
        break
    for j in range(8):
        clock(base+j*2, j%2, .058 if intro or bar==27 else .02)
    if bar in (0,2,4,12,20,27,28,30):
        chime(base, 52 if bar!=27 else 59, .157 if intro else .092, -.28)
    if bar in (0,2,4,8,12,16,20,24,28,30):
        brass(base, .12 if not intro else .071, -.52, 3.14)
    if intro:
        pipe(base, root+12, 16, .149, .11, True)
        # The ticking figure anticipates the contour of the guitar.
        figure = [[76,71,67,71,76,71,79,78],[76,72,67,72,76,72,81,79],
                  [78,72,69,72,78,72,81,78],[75,71,66,71,75,78,81,84]][bar]
        for j, note in enumerate(figure):
            pipe(base+j*2, note, 1.57, .084, -.33, True)
        if bar==0:
            kick(base)
            tom(base+8, 36, .26, .91)
            continue
    if half:
        for j in range(16):
            note = (low,mid,high,mid,low,mid,high,low+12)[j%8]
            pipe(base+j, note, .92, .055, .53, True)
    if bar in (27,31):
        hits = [0,3,6,8] if bar==27 else [0,3,6,8,11,12]
    elif half:
        hits = [0,6,10,12,14]
    elif bar in (1,2,3):
        hits = [0,6,12] if bar==1 else [0,3,6,8,11,12,14]
    elif 20<=bar<27:
        hits = [0,2,4,6,8,10,12,14]
    else:
        hits = [0,2,3,6,8,10,11,14,15] if bar%2==0 else [0,2,3,6,7,8,11,12,14]
    for k, hit in enumerate(hits):
        length = (hits+[16])[k+1]-hit
        strong = hit in (0,3,6,8,11,14)
        accent = 1.12 if strong else .78
        n = length*.94 if strong else length*.74
        key = root+12
        if hit in (2,10) and bar in (4,8,28):
            key = 43 if hit==2 else 42
        if hit==14 and bar in (7,11,19):
            key = 39
        riff(base+hit, key, n, accent*(.7 if half else 1), not strong or length<2)
        bass(base+hit, root+(12 if hit in (7,15) else 0), n, .194*accent)
        if (strong and (not half or hit!=8)) or bar in (3,22,23,26):
            kick(base+hit, .98 if strong else .72)
    if bar<2:
        continue
    for hit in ([8] if half else [4,12]):
        if not (bar==27 and hit==12):
            snare(base+hit)
    if not intro:
        for hit in range(0,12 if bar==27 else 16,2):
            brass(base+hit, .037 if hit%4==0 else .057, .5, 12 if hit%8==6 else 43)
    if change and bar!=27:
        for i in range(4):
            if bar in (7,23,31):
                snare(base+12+i, .53+i*.133)
            else:
                tom(base+12+i,[50,47,43,38][i],.63-.39*i,.69+.078*i)
    if bar==27:
        clock(base+12, False, .131)
        clock(base+14, True, .115)

# Two guitar echoes cross the stereo field, followed by a diffuse room return.
def echo(target, source, seconds, level):
    offset = round(seconds*rate)
    target[offset:] += source[:-offset, ::-1]*level


def room(source):
    result = np.zeros_like(source)
    t = seconds(1.48)
    for channel in (0, 1):
        impulse = rng.normal(size=len(t)) * np.exp(-4.7*t) * np.clip((t-.023)*13, 0, 1)
        impulse = smooth(impulse, 8)
        impulse /= np.sqrt(np.sum(impulse**2))
        fft_size = 1 << (len(t)+len(source)).bit_length()
        spec = np.fft.rfft(source[:, channel], fft_size)
        spec *= np.fft.rfft(impulse, fft_size)
        result[:, channel] = np.fft.irfft(spec, fft_size)[:size]
    return result


def db(x):
    return 20*np.log10(max(1e-8, np.sqrt(np.mean(x**2))))


for label, samples in stems.items():
    print(label, round(db(samples), 1), 'dB RMS')
mix = sum(stems.values())
echo(mix, stems['lead'], 3*step, .252)
echo(mix, stems['lead'], 6*step, .115)
echo(mix, stems['organ'], 2*step, .09)
wet = (.096*stems['lead']+.062*stems['organ']+.127*stems['bells']+.042*stems['drums'])
mix += room(wet)
echo(mix, wet, .039, .85)
echo(mix, wet, .059, .67)

# The first four bars rise to meet the downbeat as the crown clears the pool.
time = np.arange(size) / rate / step
dynamics = np.interp(time, [0, 30, 63, 64, 187, 194, 240, 257, 317, 321, 441, 445, 448, 513, 538],
                     [.69, .69, .926, 1, 1, .89, .866, 1, 1, .963, .991, .67, 1.071, 1.03, .58])
mix = .671 * np.tanh(.959*mix*dynamics[:,None])
mix[-rate:] *= np.linspace(1, 0, rate)[:, None]**2
print('mix', round(db(mix), 1), 'dB RMS, peak', round(20*np.log10(abs(mix).max()), 2), 'dBFS')
output = Path(__file__).resolve().parents[2] / "sounds" / "guardians" / "elephant-b.mp3"
output.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "2",
                "-i", "-", "-codec:a", "libmp3lame", "-b:a", "192k", "-threads", "1",
                "-metadata", "title=The Thirteenth Stroke", str(output)],
               input=mix.astype("<f4").tobytes(), check=True)
