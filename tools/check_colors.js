// Checks every lesson mix, brown recipe and recipe book color with the real paint engine.
// Run: node tools/check_colors.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
global.spectral = require('../vendor/spectral.js');
global.DATA = require('../data.js').DATA;
const Paint = vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../paint.js'), 'utf8') + '\nPaint');

let bad = 0;
const fail = (m) => { bad++; console.log('FAIL ' + m); };
const named = (a) => Paint.nameOf(a);

for (const s of DATA.steps.filter((x) => x.kind === 'mix')) {
  const a = Paint.scoopsArr({ [s.a]: 1, [s.b]: 1 }), n = named(a);
  const ok = n.d < 0.045 && n.name === DATA.names[s.color];
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${s.a} + ${s.b} = ${Paint.hexOf(a)} named ${n.name} (${n.d.toFixed(3)})`);
  if (!ok) bad++;
}
for (const w of DATA.brownWays) {
  const a = Paint.scoopsArr(w.scoops), n = named(a);
  if (!['Brown', 'Golden brown'].includes(n.name)) fail(`${w.name} makes ${n.name}`);
  else console.log(`ok   ${w.name} = ${Paint.hexOf(a)} named ${n.name}`);
}
const book = [];
for (const [, items] of DATA.book) for (const [name, r] of items) book.push({ name, a: Paint.arr(r) });
for (const b of book) {
  const n = named(b.a);
  if (n.d > 0.001 && n.name !== b.name) console.log(`note ${b.name} is closest to ${n.name}`);
}
for (let i = 0; i < book.length; i++) for (let j = i + 1; j < book.length; j++) {
  if (Paint.closeTo(book[i].a, book[j].a, 0.035)) fail(`${book[i].name} and ${book[j].name} look the same`);
}
for (const [pair, name] of Object.entries(DATA.pairNames)) {
  const [x, y] = pair.split('-'), b = book.find((v) => v.name === name);
  if (b && !Paint.closeTo(Paint.scoopsArr({ [x]: 1, [y]: 1 }), b.a)) fail(`pair ${pair} reuses the book name ${name} for another color`);
}
for (const k of ['palette', 'paintbrush', 'star', 'rainbow', 'globe']) if (!fs.existsSync(path.join(__dirname, '../media/meet', k + '.svg'))) fail('picture missing: ' + k);
const fav = fs.readFileSync(path.join(__dirname, '../favicon.svg'), 'utf8').toLowerCase();
for (const c of [{ red: 1 }, { yellow: 1 }, { blue: 1 }, { red: 1, yellow: 1 }, { yellow: 1, blue: 1 }, { red: 1, blue: 1 }, { red: 1, yellow: 1, blue: 1 }]) {
  const hex = Paint.hexOf(Paint.scoopsArr(c)).toLowerCase();
  if (!fav.includes(hex)) fail(`favicon.svg is missing ${hex} (${Object.keys(c).join('+')}); redraw it from the engine colors`);
}
const voice = JSON.parse(fs.readFileSync(path.join(__dirname, '../media/voice/lines.json'), 'utf8'));
const lines = require('../data.js').voiceLines();
for (const id of Object.keys(lines)) if (!fs.existsSync(path.join(__dirname, '../media/voice', id + '.mp3')) || voice[id] !== lines[id]) fail('voice clip missing or old: ' + id);
for (const k of Object.keys(DATA.pages)) if (!fs.existsSync(path.join(__dirname, '../media/pages', k + '.svg'))) fail('page missing: ' + k);
for (const c in DATA.meet) for (const [k] of DATA.meet[c]) if (!fs.existsSync(path.join(__dirname, '../media/meet', k + '.svg'))) fail('picture missing: ' + k);
const wordsDone = JSON.parse(fs.readFileSync(path.join(__dirname, '../media/words/lines.json'), 'utf8'));
const wordLines = require('../data.js').wordLines();
for (const [id, v] of Object.entries(wordLines)) if (!fs.existsSync(path.join(__dirname, '../media/words', id + '.mp3')) || JSON.stringify(wordsDone[id]) !== JSON.stringify(v)) fail('word clip missing or old: ' + id);
for (const c of Object.keys(DATA.names)) if (!DATA.words[c]) fail('no other-language words for ' + c);
console.log(bad ? `${bad} problem(s)` : `all good: ${book.length} recipes, ${Object.keys(lines).length} voice lines, ${Object.keys(wordLines).length} word clips`);
process.exit(bad ? 1 : 0);
