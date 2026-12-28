# Paint Pots

A color-learning web app for young kids (about 3 to 7): meet colors, paint pictures, mix paints on a palette by stirring, colors in English, Arabic, Malay and Urdu. Live at https://iqbalmuddassir.github.io/paint-pots/ (GitHub Pages from `main`, folder root).

## Run and check

- Static site, no build step and no npm dependencies. Serve the folder (`python3 -m http.server 8765 --bind 127.0.0.1`); `file://` breaks the fetches for voice clips and pictures.
- `node tools/check_colors.js` must pass before every commit. It checks that each lesson mix lands on its named color, that no two recipe book colors look alike, and that every voice clip, word clip and picture exists and matches its text.
- Check UI changes in a real browser at phone (390px), tablet (1180x820) and desktop sizes, light and dark, with no sideways scroll and no console errors.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page, all CSS, screen sections. One `<section class="scr">` per screen; the first child of each is that screen's dynamic root, except home, whose doors are static. |
| `app.js` | Screens, routing (`#home`, `#learn`, `#lesson-<id>`, `#lab`, `#studio`, `#book`, `#stickers`, `#gallery`, `#words`, `#grown-ups`), sound, Mixer, Painter. |
| `paint.js` | Paint engine: `Paint.Palette` (stir sim), `Paint.Paper` (bristle brush), color naming. Pigments are 5 fields: red, yellow, blue, white, black. |
| `data.js` | All content: pigments, pots, lessons, pictures, recipe book, color words, voice line text. Also runs in Node for the tools. |
| `vendor/spectral.js` | spectral.js 3.0.0 (Kubelka-Munk mixing). Don't edit. |
| `media/meet`, `media/pages` | OpenMoji SVGs (CC BY-SA 4.0). Fetched by `tools/fetch_art.py`. |
| `media/voice` | English clips (Kokoro). `media/words`: Arabic, Malay, Urdu clips (Chatterbox). Each has a `lines.json` of the text and `_settings` it was made with. |
| `fonts/` | Self-hosted OFL fonts and `fonts.css`. Never load fonts from Google. |

## Rules

- Voice is always pre-made MP3 clips played through Web Audio. Never use `speechSynthesis`: it sounds robotic.
  - Temporary exception, on the user's request: word clip ids listed in `DEVICE_WORDS` in `app.js` (empty now) are spoken by the device voice. Whisper hears Urdu brown as "bura", but the user listened and it is correct. Remove an id once its clip is clean. Grown-ups can switch all three languages to the device voice (`store.deviceWords`, off by default).
- Any change to spoken text in `data.js` needs its clip remade in the same change:
  - English: `cd tools && .venv/bin/python gen_voice.py` (Kokoro, voice `af_heart`, speed 0.92).
  - Color words: `cd tools && .venv-cb/bin/python gen_words.py [id ...]` (Chatterbox Multilingual; Urdu is read by the Hindi voice from the Devanagari in `urSay`). It keeps the take Whisper hears best; read its report and redo any line marked CHECK.
  - Nobody on the build side can listen to clips, so ask the user to listen to new or changed ones.
- The `tools/dl/` and `tools/.venv*/` folders (models, downloads, Python envs) are gitignored. Never commit them.
- Every picture in `DATA.meet` must be drawn mostly in its color. Check new OpenMoji pictures by eye on a contact sheet before using them.
- Mixed colors come from spectral.js through `Paint.hexOf`, never hand-picked hex values. When adding a recipe, run the check script so it stays distinct from the others.
- Look: cut construction paper (blue paper ground, paper grain, hand-cut tilted pieces, torn red top strip), Grandstander for headings and buttons, Andika for reading text. Colors and shapes live in the CSS variables at the top of `index.html`, with a dark version in the `prefers-color-scheme: dark` block. No `light-dark()`: older iPads don't support it.
- Kids tap with whole hands: every pointer handler tracks one `pointerId`, and every target is at least 44px.
- Async work (timers, fetches) checks the screen generation `gen` before touching the DOM, because the child may have left the screen.
- Progress, stickers and paintings stay in `localStorage` only. No accounts, ads, analytics or tracking.
- Keep code comments to a few words. No backward-compatibility code for old saved data unless asked.
- Credits (`CREDITS.md` and the grown-ups screen) must list every outside asset and its license.

## Releasing

1. `node tools/check_colors.js`, browser check, code review with all findings fixed.
2. Commit to `main` and push; GitHub Pages deploys it.
