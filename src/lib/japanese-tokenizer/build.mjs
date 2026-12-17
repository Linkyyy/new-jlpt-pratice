import { mkdir, writeFile } from 'node:fs/promises';
import { collectPapers } from './collect.mjs';
import { createJapaneseTokenizer } from './index.mjs';
import { sentenceKey, sentences } from './ranges.mjs';

const destination = new URL('../../../public/ja-tokens/', import.meta.url);
const [papers, tokenize] = await Promise.all([collectPapers(), createJapaneseTokenizer()]);
await mkdir(destination, { recursive: true });

const cache = new Map();
let count = 0, size = 0;
for (const [name, { texts, readings }] of papers) {
  const index = Object.create(null);
  const seen = new Map();
  for (const text of texts) {
    for (const { sentence } of sentences(text)) {
      const key = sentenceKey(sentence);
      if (seen.has(key)) {
        if (seen.get(key) !== sentence) throw new Error('Sentence key collision in ' + name);
        continue;
      }
      seen.set(key, sentence);
      const reading = readings.has(sentence);
      const cacheKey = reading ? 'r:' + sentence : 's:' + sentence;
      if (!cache.has(cacheKey)) {
        let priorEnd = 0;
        const packed = tokenize(sentence, undefined, { reading }).map(({ start, end, word, lemma, level }) => {
          if (start < priorEnd || end <= start || end > sentence.length || sentence.slice(start, end) !== word) {
            throw new Error('Misaligned token in ' + name);
          }
          if (level !== null && !/^N[1-5]$/.test(level)) throw new Error('Invalid word level in ' + name);
          priorEnd = end;
          const entry = [start, end, level ? Number(level[1]) : 0];
          if (lemma !== word) entry.push(lemma);
          return entry;
        });
        cache.set(cacheKey, packed);
        count += packed.length;
      }
      index[key] = cache.get(cacheKey);
    }
  }
  const json = JSON.stringify({ version: 1, index });
  size += Buffer.byteLength(json);
  await writeFile(new URL(name + '.json', destination), json);
}
console.log(`日语分词完成，${papers.size} 份试卷，${cache.size} 条去重文本，${count} 个词，平均每卷 ${Math.round(size / papers.size / 1024)} KiB。`);
