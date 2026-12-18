import json
import subprocess
import sys
from pathlib import Path
from piper_tts import PiperVoice

root = Path(__file__).resolve().parents[1]
voice = PiperVoice.load(sys.argv[1])
output = root / "public" / "voice"
output.mkdir(exist_ok=True)
lines = json.loads((root / "scripts" / "voice-lines.json").read_text())
for category, phrases in lines.items():
    if sys.argv[2:] and category not in sys.argv[2:]:
        continue
    for index, phrase in enumerate(phrases):
        pcm = b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(phrase))
        subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(voice.config.sample_rate),
            "-ac", "1", "-i", "-", "-af", "silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04,highpass=f=75,loudnorm=I=-19:TP=-2:LRA=7",
            "-ar", "22050", "-b:a", "48k", "-map_metadata", "-1", str(output / f"{category}-{index}.mp3")
        ], input=pcm, check=True)
