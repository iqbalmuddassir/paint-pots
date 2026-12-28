# Paint Pots

A color-learning web app for young kids. Children meet each basic color, find things of that color, paint a picture with a bristle brush, then squeeze two paints onto a palette and stir them in circles until the new color appears. A natural voice reads every step and counts the stirs, and every color word can be heard in English, Arabic, Malay and Urdu.

**Play it:** https://iqbalmuddassir.github.io/paint-pots/

## What's inside

- **Learn colors:** twelve steps from red to a rainbow. Color steps go Meet, Find, Paint, Sticker. Mix steps go Remember, Guess, Squeeze, Stir, Reveal, then Paint. The brown step shows four ways to make brown.
- **Mix lab:** eight pots, whole scoops or a dot, free mixing or "Can you make…?" challenges. If a challenge isn't solved in 30 seconds, the right pots glow and the voice gives the recipe.
- **Recipe book:** 40 colors that can be mixed from the five starter paints, unlocked by making them.
- **Paint studio:** blank paper or twelve pictures, every pot plus saved paints, three brush sizes, undo, saving to My paintings.
- **Stickers:** each finished lesson saves the child's own painting as a sticker.
- **Colors in 4 languages:** the eleven colors in English, Arabic, Malay and Urdu, each spoken aloud. The same words show up in the lessons (grown-ups can hide them).

Progress and paintings stay in the browser's local storage. There are no accounts, ads or tracking.

## How the paint works

Paint is stored as amounts of five pigments (red, yellow, blue, white, black) per spot. Colors come from [spectral.js](https://github.com/rvanwijnen/spectral.js), which mixes pigments with Kubelka-Munk theory, so red and blue make purple and red and green make brown, as real paint does. Results are cached by composition.

- **Palette:** a small fluid grid. The brush pushes the paint and carries color from place to place. The app counts circles around the paint and shows the color's name once it is evenly mixed.
- **Paper:** a bristle brush that runs out of paint, mixes into wet paint, covers dry paint and dries over a few seconds.

Everything runs on the CPU in plain JavaScript, so it works on any device.

## Run it locally

No build step. Serve the folder (the app fetches its voice clips and pictures, which doesn't work from `file://`):

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page, styles and screen layout |
| `app.js` | Screens, lessons, mix lab, studio, sound |
| `paint.js` | Paint engine: color mixing, palette, paper |
| `data.js` | Colors, lessons, pictures, recipes, voice lines |
| `media/` | Pictures, pictures to paint, English voice clips, color words in other languages |
| `tools/` | Scripts that fetch art, make voice clips and check colors |

## Tools

- `node tools/check_colors.js` checks that every lesson mix lands on its named color, that no two recipes look alike, and that every voice clip and picture exists.
- `python3 tools/fetch_art.py` downloads the pictures (works from any folder).
- `tools/gen_voice.py` makes the voice clips with Kokoro. It needs Python 3.10 or newer with `kokoro-onnx` and `soundfile`, the Kokoro model files in `tools/dl/kokoro/`, and `lame`. It only remakes clips whose text changed.
- `tools/gen_words.py` makes the Arabic, Malay and Urdu color words with Chatterbox Multilingual. It needs Python 3.11 with `chatterbox-tts`, `faster-whisper` and `setuptools<81`, plus `ffmpeg` and `lame`. Whisper transcribes each take, the take is cut down to the word, and the closest take is kept.

## License

Code: MIT. Pictures, voices, fonts and spectral.js: see [CREDITS.md](CREDITS.md).
