// Colors, lessons, pictures and voice lines. Mixed colors are computed by paint.js.
const DATA = {
  // the five starter pigments (tinting strengths tuned so equal scoops give clear mixes)
  pigments: {
    red: { hex: '#dc1450', strength: 1 },
    yellow: { hex: '#ffd400', strength: 1.8 },
    blue: { hex: '#2a5fd6', strength: 1.6 },
    white: { hex: '#ffffff', strength: 1 },
    black: { hex: '#1c1c1c', strength: 2 },
  },

  // pots kids can scoop from: one scoop of each holds these pigments
  pots: {
    red: { red: 1 }, yellow: { yellow: 1 }, blue: { blue: 1 }, white: { white: 1 }, black: { black: 1 },
    orange: { red: 0.5, yellow: 0.5 }, green: { yellow: 0.5, blue: 0.5 }, purple: { red: 0.5, blue: 0.5 },
    pink: { red: 0.5, white: 0.5 }, gray: { black: 0.5, white: 0.5 }, brown: { red: 0.5, yellow: 0.25, blue: 0.25 },
  },
  potOrder: ['red', 'yellow', 'blue', 'white', 'black', 'orange', 'green', 'purple'],

  names: {
    red: 'Red', yellow: 'Yellow', blue: 'Blue', white: 'White', black: 'Black', orange: 'Orange',
    green: 'Green', purple: 'Purple', pink: 'Pink', gray: 'Gray', brown: 'Brown',
  },

  // things to meet, by color: picture file in media/meet, and what the voice says
  meet: {
    red: [['apple', 'A red apple!'], ['strawberry', 'A red strawberry!'], ['ladybug', 'A red ladybug!'], ['fire-engine', 'A red fire engine!']],
    blue: [['whale', 'A blue whale!'], ['jeans', 'Blue jeans!'], ['droplet', 'A blue water drop!'], ['fish', 'A blue fish!']],
    purple: [['grapes', 'Purple grapes!'], ['umbrella', 'A purple umbrella!'], ['hyacinth', 'A purple flower!'], ['purple-heart', 'A purple heart!']],
    yellow: [['banana', 'A yellow banana!'], ['sun', 'The yellow sun!'], ['chick', 'A yellow chick!'], ['lemon', 'A yellow lemon!']],
    orange: [['orange', 'A juicy orange!'], ['carrot', 'An orange carrot!'], ['fox', 'An orange fox!'], ['basketball', 'An orange ball!']],
    green: [['frog', 'A green frog!'], ['leaf', 'Green leaves!'], ['turtle', 'A green turtle!'], ['broccoli', 'Green broccoli!']],
    white: [['sheep', 'A white sheep!'], ['swan', 'A white swan!'], ['snowman', 'A white snowman!'], ['egg', 'A white egg!']],
    pink: [['pig', 'A pink pig!'], ['flamingo', 'A pink flamingo!'], ['blossom', 'A pink flower!'], ['shell', 'A pink shell!']],
    black: [['top-hat', 'A black hat!'], ['eight-ball', 'A black ball!'], ['penguin', 'A black and white penguin!'], ['black-heart', 'A black heart!']],
    gray: [['elephant', 'A gray elephant!'], ['koala', 'A gray koala!'], ['rock', 'A gray rock!'], ['mouse', 'A gray mouse!']],
    brown: [['bear', 'A brown bear!'], ['chestnut', 'A brown chestnut!'], ['monkey', 'A brown monkey!'], ['cookie', 'A brown cookie!']],
  },
  // colors too close to each other to use as wrong answers in "find it"
  lookalike: {
    red: ['pink', 'orange', 'brown'], blue: ['purple', 'gray'], purple: ['blue', 'pink'], yellow: ['orange'],
    orange: ['red', 'yellow', 'brown'], green: [], white: ['gray', 'black'], pink: ['red', 'purple'],
    black: ['gray', 'purple'], gray: ['white', 'black'], brown: ['orange', 'red'],
  },

  // pages to paint: OpenMoji drawings; "paint" lists the fills kids color in
  pages: {
    apple: { name: 'apple', paint: ['#ea5a47', '#d22f27'] },
    whale: { name: 'whale', paint: ['#61b2e4'] },
    grapes: { name: 'grapes', paint: ['#b399c8', '#8967aa'] },
    banana: { name: 'banana', paint: ['#fcea2b', '#f1b31c'] },
    orange: { name: 'orange', paint: ['#f1b31c', '#e27022'] },
    frog: { name: 'frog', paint: ['#b1cc33'] },
    sheep: { name: 'sheep', paint: ['#ffffff', '#fff'], paper: ['#bfe1f6', '#a8d67c'] },
    pig: { name: 'pig', paint: ['#ffa7c0', '#e67a94'] },
    cat: { name: 'cat', paint: ['#3f3f3f'] },
    elephant: { name: 'elephant', paint: ['#9b9b9a'] },
    bear: { name: 'bear', paint: ['#6a462f'] },
    rainbow: { name: 'rainbow', bands: ['#ea5a47', '#f4aa41', '#fcea2b', '#b1cc33', '#92d3f5', '#b399c8'] },
  },

  // the lesson path
  steps: [
    { id: 'red', kind: 'color', color: 'red', page: 'apple', paint: 'Paint the apple red!' },
    { id: 'blue', kind: 'color', color: 'blue', page: 'whale', paint: 'Paint the whale blue!' },
    { id: 'purple', kind: 'mix', a: 'red', b: 'blue', color: 'purple', page: 'grapes', paint: 'Paint the grapes purple!' },
    { id: 'yellow', kind: 'color', color: 'yellow', page: 'banana', paint: 'Paint the banana yellow!' },
    { id: 'orange', kind: 'mix', a: 'red', b: 'yellow', color: 'orange', page: 'orange', guess: true, paint: 'Paint the orange with orange paint!' },
    { id: 'green', kind: 'mix', a: 'blue', b: 'yellow', color: 'green', page: 'frog', guess: true, paint: 'Paint the frog green!' },
    { id: 'white', kind: 'color', color: 'white', page: 'sheep', paint: 'Paint the sheep white!' },
    { id: 'pink', kind: 'mix', a: 'red', b: 'white', color: 'pink', page: 'pig', guess: true, paint: 'Paint the pig pink!' },
    { id: 'black', kind: 'color', color: 'black', page: 'cat', paint: 'Paint the cat black!' },
    { id: 'gray', kind: 'mix', a: 'black', b: 'white', color: 'gray', page: 'elephant', guess: true, paint: 'Paint the elephant gray!' },
    { id: 'brown', kind: 'mix', a: 'red', b: 'green', color: 'brown', page: 'bear', guess: true, ways: true, paint: 'Paint the bear brown!' },
    { id: 'rainbow', kind: 'rainbow', page: 'rainbow', paint: 'Paint the rainbow with all your colors!' },
  ],

  // ways to make brown (scoops of pots)
  brownWays: [
    { name: 'Red + green', scoops: { red: 1, green: 1 }, note: 'Red and green sit opposite each other on the color wheel.' },
    { name: 'Orange + purple', scoops: { orange: 1, purple: 1 }, note: 'Two mixed colors, mixed again.' },
    { name: 'Red, yellow and blue', scoops: { red: 2, yellow: 1, blue: 1 }, note: 'All three first colors, with extra red.' },
    { name: 'Orange + a little blue', scoops: { orange: 3, blue: 1 }, note: 'Makes a golden brown.' },
  ],

  // the recipe book: scoops of starter paints (0.25 is "a dot")
  book: [
    ['Made from two first colors', [['Orange', { red: 1, yellow: 1 }], ['Green', { yellow: 1, blue: 1 }], ['Purple', { red: 1, blue: 1 }]]],
    ['In-between colors', [['Red-orange', { red: 2, yellow: 1 }], ['Golden yellow', { yellow: 4, red: 1 }], ['Lime green', { yellow: 2, blue: 1 }], ['Teal', { blue: 4, yellow: 1 }], ['Violet', { blue: 2, red: 1 }], ['Raspberry', { red: 6, blue: 1 }]]],
    ['Lighter: add white', [['Pink', { red: 1, white: 1 }], ['Baby pink', { red: 1, white: 6 }], ['Sky blue', { blue: 1, white: 2 }], ['Lavender', { red: 1, blue: 1, white: 3 }], ['Peach', { red: 1, yellow: 1, white: 4 }], ['Mint', { yellow: 1, blue: 2, white: 8 }], ['Cream', { yellow: 1, white: 12 }], ['Light gray', { black: 1, white: 3 }]]],
    ['Darker: add black', [['Maroon', { red: 2, black: 1, yellow: 0.25 }], ['Dark blue', { blue: 1, black: 1 }], ['Forest green', { yellow: 1, blue: 2, black: 2 }], ['Olive', { yellow: 3, black: 4 }], ['Dark purple', { red: 1, blue: 1, black: 1 }], ['Gray', { black: 1, white: 1 }], ['Charcoal', { black: 3, white: 1 }]]],
    ['Earthy colors', [['Brown', { red: 2, yellow: 1, blue: 1 }], ['Rust', { red: 4, yellow: 2, blue: 1 }], ['Chocolate', { red: 2, yellow: 1, black: 3, blue: 0.25 }], ['Golden brown', { red: 3, yellow: 3, blue: 2 }], ['Tan', { red: 3, yellow: 2, blue: 2, white: 8 }], ['Beige', { red: 1, yellow: 1, blue: 1, white: 8 }], ['Khaki', { red: 1, yellow: 1, blue: 1, white: 3 }]]],
    ['Special colors', [['Seafoam', { blue: 4, yellow: 1, white: 8 }], ['Coral', { red: 2, yellow: 1, white: 3 }], ['Burgundy', { red: 3, blue: 1, black: 1 }], ['Mustard', { yellow: 2, red: 1, blue: 1 }], ['Gold', { yellow: 6, red: 2, blue: 1 }]]],
    ['Skin colors', [['Light skin tone', { red: 2, yellow: 1, blue: 1, white: 12 }], ['Medium skin tone', { red: 2, yellow: 2, blue: 1, white: 4 }], ['Golden skin tone', { red: 4, yellow: 4, blue: 2, white: 3 }], ['Deep skin tone', { red: 4, yellow: 2, blue: 1, black: 4 }]]],
  ],

  // names for even mixes of two pots (so the mix lab can name them)
  pairNames: {
    'red-yellow': 'Orange', 'red-blue': 'Purple', 'red-white': 'Pink', 'red-black': 'Dark red', 'red-orange': 'Red-orange',
    'red-green': 'Brown', 'red-purple': 'Plum', 'yellow-blue': 'Green', 'yellow-white': 'Light yellow', 'yellow-black': 'Olive green',
    'yellow-orange': 'Golden yellow', 'yellow-green': 'Lime green', 'yellow-purple': 'Mustard', 'blue-white': 'Light blue',
    'blue-black': 'Dark blue', 'blue-orange': 'Muddy green', 'blue-green': 'Sea green', 'blue-purple': 'Indigo', 'white-black': 'Gray',
    'white-orange': 'Peach', 'white-green': 'Light green', 'white-purple': 'Lavender', 'black-orange': 'Olive brown',
    'black-green': 'Dark green', 'black-purple': 'Dark purple', 'orange-green': 'Mustard', 'orange-purple': 'Brown', 'green-purple': 'Muddy green',
  },

  // color words in Arabic, Malay and Urdu. Urdu also in Devanagari, which the Hindi voice reads aloud.
  langs: [
    { id: 'ar', name: 'Arabic', dir: 'rtl' },
    { id: 'ms', name: 'Malay', dir: 'ltr' },
    { id: 'ur', name: 'Urdu', dir: 'rtl' },
  ],
  words: {
    colors: { en: 'Colors', ar: 'أَلْوَان', ms: 'Warna', ur: 'رنگ', urSay: 'रंग' },
    red: { ar: 'أَحْمَر', ms: 'Merah', ur: 'لال', urSay: 'लाल' },
    blue: { ar: 'أَزْرَق', ms: 'Biru', ur: 'نیلا', urSay: 'नीला' },
    purple: { ar: 'بَنَفْسَجِيّ', arAlt: 'أُرْجُوَانِيّ', ms: 'Ungu', ur: 'جامنی', urSay: 'जामनी' },
    yellow: { ar: 'أَصْفَر', ms: 'Kuning', ur: 'پیلا', urSay: 'पीला' },
    orange: { ar: 'بُرْتُقَالِيّ', ms: 'Oren', ur: 'نارنجی', urSay: 'नारंजी' },
    green: { ar: 'أَخْضَر', ms: 'Hijau', ur: 'ہرا', urSay: 'हरा' },
    white: { ar: 'أَبْيَض', ms: 'Putih', ur: 'سفید', urSay: 'सफ़ेद' },
    pink: { ar: 'وَرْدِيّ', ms: 'Merah jambu', ur: 'گلابی', urSay: 'गुलाबी' },
    black: { ar: 'أَسْوَد', ms: 'Hitam', ur: 'کالا', urSay: 'काला' },
    gray: { ar: 'رَمَادِيّ', ms: 'Kelabu', ur: 'سرمئی', urSay: 'सुरमई' },
    brown: { ar: 'بُنِّيّ', ms: 'Coklat', ur: 'بھورا', urSay: 'भूरा' },
  },

  // fixed voice lines (more are built from the data above, see voiceLines())
  say: {
    'locked': 'Finish the one before it first!',
    'find-all': 'You found them all!',
    'dip': 'Dip your brush in the paint!',
    'keep-going': 'Keep going!',
    'almost': 'Almost there!',
    'beautiful': 'Beautiful!',
    'sticker': 'You got a sticker!',
    'guess': 'What will they make?',
    'find-out': "Let's find out!",
    'guessed': 'You guessed it!',
    'squeeze': 'Squeeze the paints onto the palette!',
    'stir': 'Now stir it round and round!',
    'more-brown': 'There are more ways to make brown. Try one!',
    'rainbow-done': 'What a rainbow!',
    'book-open': 'The recipe book is open!',
    'new-color': 'You made a new color!',
    'saved': 'Saved to your paints!',
    'yay': 'You did it!',
    'try-again': 'That is a different color. Try again!',
    'pick-two': 'Pick some paints, then stir!',
    'painting-saved': 'Your painting is saved!',
    'colors': 'Colors!',
  },
};

// every voice line the app can play: id -> text (tools/gen_voice.py turns these into MP3s)
function voiceLines() {
  const L = { ...DATA.say };
  const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const N = DATA.names;
  ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'].forEach((w, i) => { L['n' + (i + 1)] = w + '!'; });
  for (const c in N) {
    L['pot-' + c] = N[c] + '!';
    L['this-' + c] = 'This is ' + c + '!';
    L['find-' + c] = 'Find the ' + c + ' things!';
    L['wrong-' + c] = 'That one is ' + c + '.';
  }
  for (const c in DATA.meet) for (const [k, t] of DATA.meet[c]) L['thing-' + k] = t;
  for (const s of DATA.steps) {
    L['paint-' + s.id] = s.paint;
    if (s.kind === 'mix') {
      L['know-' + s.id] = `You know ${s.a}, and you know ${s.b}.`;
      L['mix-' + s.id] = `${N[s.a]} and ${s.b} make ${s.color}. ${N[s.color]} it is!`;
    }
  }
  const names = new Set([...Object.values(N), ...Object.values(DATA.pairNames)]);
  for (const [, items] of DATA.book) for (const [n] of items) names.add(n);
  for (const n of names) L['is-' + slug(n)] = n + ' it is!';
  const words = ['a dot of', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  for (const [, items] of DATA.book) for (const [n, r] of items) {
    L['ask-' + slug(n)] = `Can you make ${n.toLowerCase()}?`;
    const parts = Object.entries(r);
    const allOne = parts.every(([, a]) => a === 1);
    const said = parts.map(([k, a]) => allOne ? k : (a < 1 ? 'a dot of ' + k : words[a] + ' ' + k));
    const list = said.length > 1 ? said.slice(0, -1).join(', ') + ' and ' + said[said.length - 1] : said[0];
    L['hint-' + slug(n)] = `Need a hint? Try ${list}!`;
  }
  return L;
}
// the Arabic, Malay and Urdu clips (tools/gen_words.py): id -> [language, text to say, text a listener should hear]
function wordLines() {
  const L = {};
  for (const [key, w] of Object.entries(DATA.words)) {
    L['ar-' + key] = ['ar', w.ar, w.ar];
    L['ms-' + key] = ['ms', w.ms, w.ms];
    L['ur-' + key] = ['ur', w.urSay, w.urSay];
  }
  return L;
}
if (typeof module !== 'undefined') module.exports = { DATA, voiceLines, wordLines };
