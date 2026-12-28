"""Arabic, Malay and Urdu word clips with Chatterbox; Whisper picks the best take."""
import difflib, json, os, subprocess, sys, tempfile, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'media', 'words')
TAKES = 8
# Chatterbox language for each app language; Urdu is read by the Hindi voice from Devanagari spelling
TTS_LANG = {'ar': 'ar', 'ms': 'ms', 'ur': 'hi'}
SETTINGS = f'{sorted(TTS_LANG.items())} takes{TAKES} cfg0/.3/.5 temp.6/.8 tail-50dB120ms I-17 V5'


def lines():
    out = subprocess.run(['node', os.path.join(HERE, 'words_lines.js')], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def plain(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if c != '\u0640' and not ('\u064b' <= c <= '\u0652' or c == '\u0670'))
    return ''.join(c for c in s.lower() if c.isalnum() or unicodedata.category(c) in ('Mn', 'Mc'))


def sim(said, heard):
    return difflib.SequenceMatcher(None, plain(said), plain(heard)).ratio()


def tighten(x, sr, after):
    # end at the first 120 ms of quiet after the word, then fade
    import numpy as np
    hop = int(sr * 0.02)
    db = [20 * np.log10(np.sqrt(np.mean(x[i:i + hop] ** 2)) + 1e-9) for i in range(0, len(x), hop)]
    start, run, end = max(0, int(after * sr) // hop), 0, len(db)
    for j in range(start, len(db)):
        run = run + 1 if db[j] < -50 else 0
        if run == 6:
            end = j - 5
            break
    n = min(len(x), end * hop + int(sr * 0.08))
    y = x[:n].copy()
    f = min(n, int(sr * 0.04))
    y[n - f:] *= np.linspace(1, 0, f, dtype=y.dtype)
    return y


def to_mp3(wav, mp3):
    with tempfile.TemporaryDirectory() as d:
        clean = os.path.join(d, 'c.wav')
        trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af',
                        f'{trim},areverse,{trim},areverse,loudnorm=I=-17:TP=-1.5:LRA=7,apad=pad_dur=0.08',
                        '-ar', '24000', '-ac', '1', clean], check=True)
        subprocess.run(['lame', '--quiet', '-m', 'm', '-V', '5', clean, mp3], check=True)


def main():
    want = lines()
    os.makedirs(OUT, exist_ok=True)
    done_path = os.path.join(OUT, 'lines.json')
    done = json.load(open(done_path)) if os.path.exists(done_path) else {}
    todo = {k: v for k, v in want.items() if done.get(k) != v or not os.path.exists(os.path.join(OUT, k + '.mp3')) or k in sys.argv[1:] or done.get('_settings') != SETTINGS}
    for f in os.listdir(OUT):
        if f.endswith('.mp3') and f[:-4] not in want:
            os.remove(os.path.join(OUT, f))
    if todo:
        import torch, torchaudio
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        from faster_whisper import WhisperModel
        tts = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
        asr = WhisperModel('small', device='cpu', compute_type='int8')
        for n, (key, (lang, text, heard)) in enumerate(sorted(todo.items()), 1):
            best = None
            with tempfile.TemporaryDirectory() as d:
                for t in range(TAKES):
                    torch.manual_seed(1000 + t)
                    wav = tts.generate(text, language_id=TTS_LANG[lang], exaggeration=0.5,
                                       cfg_weight=(0.0, 0.3, 0.5)[t % 3], temperature=(0.6, 0.8)[t % 2])
                    raw = os.path.join(d, f'{t}r.wav')
                    torchaudio.save(raw, wav, tts.sr)
                    segs, _ = asr.transcribe(raw, language=TTS_LANG[lang], beam_size=5, word_timestamps=True)
                    words = [w for s in segs for w in (s.words or [])]
                    if not words:
                        continue
                    # the shortest run of words from the start that matches the word best
                    k = max(range(1, min(4, len(words)) + 1), key=lambda i: (round(sim(''.join(w.word for w in words[:i]), heard), 2), -i))
                    a = max(0.0, words[0].start - 0.08)
                    rest = wav[0, int(a * tts.sr):].numpy()
                    cut = torch.from_numpy(tighten(rest, tts.sr, words[k - 1].end - a - 0.15)).unsqueeze(0)
                    path = os.path.join(d, f'{t}.wav')
                    torchaudio.save(path, cut, tts.sr)
                    segs, _ = asr.transcribe(path, language=TTS_LANG[lang], beam_size=5)
                    said = ' '.join(s.text for s in segs).strip()
                    secs = cut.shape[-1] / tts.sr
                    score = sim(said, heard) - (0.1 if secs > 1.8 else 0)
                    if not best or score > best[0]:
                        best = (score, t, said, secs, path)
                    if score >= 0.99:
                        break
                if not best:
                    print(f'FAIL {key}: no take had speech', flush=True)
                    continue
                to_mp3(best[4], os.path.join(OUT, key + '.mp3'))
            flag = 'ok ' if best[0] >= 0.75 else 'CHECK'
            print(f'{flag} {n}/{len(todo)} {key}: "{text}" heard "{best[2]}" score {best[0]:.2f} take {best[1]} {best[3]:.1f}s', flush=True)
            done[key] = want[key]
            json.dump(done, open(done_path, 'w'), ensure_ascii=False, indent=1)
    done = {k: v for k, v in done.items() if k in want}
    done['_settings'] = SETTINGS
    json.dump(done, open(done_path, 'w'), ensure_ascii=False, indent=1)
    print(f'{len(want)} words, {len(todo)} made')


if __name__ == '__main__':
    sys.exit(main())
