"""Make the voice clips with Kokoro (open-source voice model, Apache 2.0).
Run from inside tools/ with the venv: .venv/bin/python gen_voice.py
Only new or changed lines are made; clips no longer used are deleted.
Model files go in tools/dl/kokoro/ (kokoro-v1.0.onnx, voices-v1.0.bin from the kokoro-onnx GitHub release model-files-v1.0)."""
import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED, OUT = 'af_heart', 0.92, '../media/voice'
lines = json.loads(subprocess.run(['node', 'voice_lines.js'], capture_output=True, text=True, check=True).stdout)
man_path = f'{OUT}/lines.json'
old = json.load(open(man_path)) if os.path.exists(man_path) else {}
todo = {k: t for k, t in lines.items() if old.get(k) != t or not os.path.exists(f'{OUT}/{k}.mp3')}
for f in os.listdir(OUT):
    if f.endswith('.mp3') and f[:-4] not in lines:
        os.remove(f'{OUT}/{f}')
if todo:
    k = Kokoro('dl/kokoro/kokoro-v1.0.onnx', 'dl/kokoro/voices-v1.0.bin')
    for i, (key, text) in enumerate(todo.items()):
        samples, sr = k.create(text, voice=VOICE, speed=SPEED, lang='en-us')
        wav = f'{OUT}/{key}.wav'
        sf.write(wav, samples, sr)
        subprocess.run(['lame', '--quiet', '-m', 'm', '-V', '5', wav, f'{OUT}/{key}.mp3'], check=True)
        os.remove(wav)
        print(f'{i + 1}/{len(todo)} {key}: {text}', flush=True)
json.dump(lines, open(man_path, 'w'), indent=1, sort_keys=True)
print(len(lines), 'lines,', len(todo), 'made')
