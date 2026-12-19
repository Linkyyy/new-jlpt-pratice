import { readFile, readdir } from 'node:fs/promises';
import { lookupBlocks } from './text.mjs';
import { listeningLines } from '../../data/listening-options.mjs';

const data = new URL('../../data/', import.meta.url);
const read = async file => JSON.parse(await readFile(new URL(file, data), 'utf8'));
const placeholder = /^(?:听力第\s*\d+\s*题：请听音频|请选择第\s*\d+\s*题的答案|选项\s*\d+（以音频为准）)/u;
const compact = blocks => blocks.join('').replace(/\s/gu, '');

/** Collect mobile lookup text by source paper, including passages shared by several questions. */
export async function collectPapers() {
  const papers = new Map();
  const readingPapers = new Map();
  function paper(key) {
    if (!papers.has(key)) papers.set(key, { texts: new Set(), readings: new Set() });
    return papers.get(key);
  }

  const { groups } = await read('imported-bank/index.json');
  for (const { period, level, file } of groups) {
    const { questions, sourceMetadata } = await read(`imported-bank/questions/${file}`);
    if (!questions.length) continue;
    // Section 11 is the pronunciation task even when the prompt only says
    // 「ひらがなで どう かきますか」. Older banks lack section metadata.
    const types = new Map(sourceMetadata?.questions?.map(row => [row.id, row.questionType]));
    const { texts, readings } = paper(`${period}-${level}`);
    for (const { id, category, instruction, prompt, options, passage, richText } of questions) {
      const pronunciation = category === '词汇' && (types.has(id) ? types.get(id) === 11 : /読み方|よみかた/u.test(instruction));
      const article = passage ? lookupBlocks(passage, richText) : [];
      const title = lookupBlocks(prompt, richText);
      // QuestionBody replaces a repeated passage with a localized instruction.
      if (!article.length || compact(title) !== compact(article)) {
        for (const block of title) if (!placeholder.test(block)) texts.add(block);
      }
      for (const option of options) {
        for (const block of lookupBlocks(option.text, richText)) {
          if (placeholder.test(block)) continue;
          texts.add(block);
          if (pronunciation && /^[ぁ-ゖーァ-ヶ]+$/u.test(block.trim())) {
            readings.add(block.trim());
          }
        }
      }
      if (category === '阅读') {
        readingPapers.set(id, texts);
        for (const block of article) texts.add(block);
      }
    }
  }

  const originals = await read('question-bank.json');
  for (const [level, years] of Object.entries(originals.papers)) {
    for (const [year, { vocabulary, grammar, reading }] of Object.entries(years)) {
      const { texts } = paper(`${year}-${level}`);
      for (const [, prompt, options] of [...vocabulary, ...grammar, ...reading.questions]) {
        texts.add(prompt);
        for (const option of options) texts.add(option);
      }
      texts.add(reading.passage);
      for (const [id] of reading.questions) readingPapers.set(id, texts);
    }
  }

  // The translation reader also displays transcribed images and plain paragraph text.
  for (const level of ['n1', 'n2', 'n3', 'n4', 'n5']) {
    const index = await read(`passage-translations/${level}-index.json`);
    const passages = await read(`passage-translations/${level}.zh.json`);
    for (const [id, position] of Object.entries(index)) {
      const texts = readingPapers.get(id);
      if (!texts) continue;
      for (const entry of passages[position].paragraphs) texts.add(entry.completedOriginal ?? entry.original);
    }
  }

  for (const file of (await readdir(new URL('listening-subtitles/', data))).sort()) {
    if (!/^\d{6}n[1-5]\.json$/u.test(file)) continue;
    const { session, level, subtitles, questions } = await read(`listening-subtitles/${file}`);
    const { texts } = paper(`${session.replace('-', '')}-${level}`);
    const recordings = Object.groupBy(subtitles, cue => cue.audio_file);
    for (const { audio_file, section_no } of questions) {
      for (const cue of listeningLines(recordings[audio_file], section_no, level)) texts.add(cue.text);
    }
  }
  return papers;
}
