"""Under the Frangipani. Render with Python and NumPy, then encode the WAV as MP3."""
import wave
import numpy as np

rate = 32000
beat = 60 / 64
rng = np.random.default_rng(731)
mix = np.zeros((48 * 4 * int(beat * rate), 2), dtype=np.float32)
tau = np.pi * 2


def play(at, note, length, volume, pan, instrument):
    start = round((at * beat + rng.uniform(-0.018, 0.018)) * rate)
    t = np.arange(round(length * beat * rate)) / rate
    phase = tau * 440 * 2 ** ((note - 69) / 12) * t
    if instrument == "air":
        voice = sum(np.sin(phase * tuning + 0.22 * np.sin(2.1 * t))
                    for tuning in (0.998, 1.002, 2.001))
        voice *= np.sin(np.pi * t / t[-1]) ** 2 * 0.33
    else:
        # Soft electric piano, and muted harp strings answering on the left.
        harp = instrument == "harp"
        partials = (1, .44, .27, .09, .11, .055, .03) if harp else (1, .24, .14, .025, .016)
        voice = np.zeros_like(t)
        decay = (1.4 if harp else .68) * 2 ** ((note - 60) / 46)
        for harmonic, weight in enumerate(partials, 1):
            angle = phase * harmonic * (1 + .00006 * harmonic ** 2)
            tone = .7 * np.sin(angle) + .3 * np.sin(angle * 1.0017)
            voice += weight * tone * np.exp(-t * decay * harmonic ** 1.35)
        voice *= (1 - np.exp(-t * (230 if harp else 84))) ** 2
        voice *= np.minimum(1, (t[-1] - t) / .43) ** 2
    voice *= volume * rng.uniform(.91, 1.08)
    indices = (start + np.arange(len(t))) % len(mix)
    mix[indices, 0] += voice * np.sqrt(1 - pan)
    mix[indices, 1] += voice * np.sqrt(1 + pan)


# Bass and open voicings. The last A suspended chord resolves into the first bar.
chords = {
    "D": (38, 57, 62, 66, 76), "G": (43, 54, 59, 62, 69),
    "Bm": (35, 54, 57, 62, 73), "A": (40, 57, 59, 64, 73),
    "Em": (40, 55, 59, 62, 66), "F#m": (42, 52, 57, 61, 69),
    "D/F": (42, 57, 62, 64, 69), "Asus": (33, 52, 59, 62, 69),
}
verse = "D G Bm A G D/F Em Asus".split()
bridge = "Em F#m G D Bm F#m G Asus".split()
coda = "G D/F Em Bm G D/F Em Asus".split()
# Each pair gives the entrance in beats and the pitch.
theme = [
    [(1, 69), (1.75, 73), (2.5, 76)], [(0, 74), (2.5, 71)],
    [(.5, 69), (1.5, 66), (3, 62)], [(1, 64)],
    [(0, 66), (1.5, 69), (2, 71)], [(.5, 69), (2, 64), (3, 66)],
    [(0, 67), (2, 66), (2.75, 62)], [(.5, 64)],
]
answer = [
    [(.5, 71), (1.5, 74), (2.5, 78)], [(0, 76), (2, 73)],
    [(0, 74), (1.5, 71), (3, 69)], [(1, 66), (2.5, 64)],
    [(0, 62), (1.5, 66), (2.5, 69)], [(0, 73), (2, 69)],
    [(.5, 71), (2, 69), (3, 66)], [(0, 64), (2, 62)],
]
for bar, name in enumerate(verse * 2 + bridge + verse + bridge + coda):
    section, phrase = divmod(bar, 8)
    at = bar * 4
    bass, *notes = chords[name]
    play(at, bass, 5, .36, 0, "keys")
    for index, note in enumerate(notes[:3]):
        play(at + .045 * index, note, 4.4, .17, .16, "keys")
        if section in (1, 2, 4, 5):
            play(at - .8, note, 6, .115, (index - 1) * .67, "air")
    if section != 5 or phrase < 6:
        pattern = [(0.54, 0), (1, 1), (2.54, 2), (3.54, 1)]
        if bar % 2:
            pattern = [(.54, 1), (1.54, 2), (2, 3), (3, 0)]
        for offset, index in pattern:
            play(at + offset, notes[index], 2.7, .13, -.42, "harp")
    melody = answer if section in (2, 4) else theme
    for offset, note in melody[phrase]:
        if section in (0, 5) and offset > 2:
            continue
        if section == 5 and phrase >= 6:
            continue
        play(at + offset, note, 3.8, .36, .22, "keys")
        if section == 4 and offset < 1:
            play(at + offset + .08, note - 12, 3.1, .14, -.15, "harp")

# Circular convolution carries the room's tail across the loop boundary.
for channel in range(2):
    t = np.arange(3 * rate) / rate
    room = rng.normal(size=len(t)) * np.exp(-2.2 * t) * np.minimum(1, t * 18)
    room[:720] = 0
    room /= np.linalg.norm(room)
    wet = np.fft.irfft(np.fft.rfft(mix[:, channel]) * np.fft.rfft(room, len(mix)))
    mix[:, channel] += .24 * wet
with wave.open("frangipani.wav", "wb") as output:
    output.setparams((2, 2, rate, 0, "NONE", ""))
    output.writeframes((mix * (26000 / np.abs(mix).max())).astype("<i2").tobytes())
