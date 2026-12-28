// Prints every voice line in data.js as JSON (id -> text) for gen_voice.py.
const { voiceLines } = require('../data.js');
process.stdout.write(JSON.stringify(voiceLines(), null, 1));
