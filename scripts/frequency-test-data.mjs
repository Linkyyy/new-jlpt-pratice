import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => JSON.parse(fs.readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));

// The same listening question may exist in both the practice and transcript banks.
export function assertProductionQuestions(corpus) {
  const expected = new Set();
  for (const { file } of read('imported-bank/index.json').groups) {
    const bank = read(`imported-bank/questions/${file}`);
    for (const { id } of [...bank.questions, ...bank.unavailable]) expected.add(`imported:${id}`);
  }
  for (const { file } of read('frequency-listening/index.json').groups) {
    for (const { id } of read(`frequency-listening/exams/${file}`).questions) expected.add(`imported:${id}`);
  }
  for (const years of Object.values(read('question-bank.json').papers)) {
    for (const { vocabulary, grammar, reading } of Object.values(years)) {
      for (const [id] of [...vocabulary, ...grammar, ...reading.questions]) expected.add(`original:${id}`);
    }
  }
  assert.equal(corpus.questions.length, expected.size);
  assert.equal(corpus.summary.questions, expected.size);
  assert.deepEqual(new Set(corpus.questions.map(([id, source]) => `${source}:${id}`)), expected);
}
