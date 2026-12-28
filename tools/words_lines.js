const { wordLines } = require('../data.js');
process.stdout.write(JSON.stringify(wordLines(), null, 1));
