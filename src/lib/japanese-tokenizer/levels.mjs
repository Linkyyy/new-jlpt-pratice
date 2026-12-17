// Offline generation only. The browser receives the resolved grade, never the dictionaries.
import { readFileSync } from 'node:fs';

function dictionary(name) {
  const file = new URL(`../../data/frequency-levels/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function normalize(text) {
  if (!text || text === '*') return '';
  return text.normalize('NFKC').trim();
}

// Only readings fold to hiragana. デモ and でも are different headwords.
function normalizeReading(text) {
  return normalize(text).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// In a 読み方 question an option is one pronunciation, even if it is a
// deliberately invalid distractor. Only assign a grade if all readings agree.
export function createReadingResolver() {
  const grades = new Map();
  for (const [, reading, level] of dictionary('entries')) {
    const key = normalizeReading(reading);
    if (key) grades.set(key, grades.has(key) && grades.get(key) !== level ? null : level);
  }
  return reading => grades.get(normalizeReading(reading)) ?? null;
}

// Kuromoji supplies the surface reading. Replace only the matching kana ending
// to recover the dictionary reading, e.g. 書い／カイ → 書く／かく.
function lemmaReading(word, reading, surface) {
  if (!reading || !surface || surface === word) return reading;
  const stem = word.replace(/[ぁ-ゖー]+$/u, '');
  if (stem === word || !surface.startsWith(stem)) return reading;
  const ending = surface.slice(stem.length);
  if (!reading.endsWith(ending)) return reading;
  const stemReading = reading.slice(0, reading.length - ending.length);
  // 来る changes the reading of the kanji itself (来た、来ない).
  if (word === '来る' && (stemReading === 'き' || stemReading === 'こ')) return 'くる';
  return stemReading + word.slice(stem.length);
}

/** Resolve a whole word against the local reference lists and reviewed estimates. */
export function createLevelResolver() {
  const words = new Map();
  function add(label, reading, level, method, overridesVariant = false) {
    const word = normalize(label);
    const key = normalizeReading(reading);
    if (!words.has(word)) words.set(word, new Map());
    const readings = words.get(word);
    const prior = readings.get(key);
    if (!prior || (overridesVariant && prior.method === 'dictionary-variant')) {
      readings.set(key, { level, method });
    } else if (prior.method === method && prior.level !== level) {
      // This feature can only show one grade. Preserve ambiguity instead of
      // picking whichever of two published grades happened to be listed first.
      prior.level = null;
    }
  }

  for (const [word, reading, level] of dictionary('entries')) add(word, reading, level, 'primary');
  const reviewed = dictionary('reviewed-entries');
  for (const row of [...dictionary('expression-entries'), ...reviewed]) {
    if (row.kind !== 'idiom' || words.has(row.label)) continue;
    for (const level of row.levels ?? [row.level]) add(row.label, '', level, 'idiom');
  }
  // Match frequency-review.mjs precedence. With no POS argument we cannot
  // verify the sense of restricted entries such as わく (noun).
  for (const row of [
    ...dictionary('supplement-entries'),
    ...reviewed.filter(row => row.method !== 'editorial'),
    ...reviewed.filter(row => row.method === 'editorial'),
  ]) {
    if (row.kind !== 'word' || row.pos) continue;
    for (const level of row.levels) add(row.label, row.reading, level, row.method, row.overridesVariant);
  }

  return function resolveLevel(lemma, reading = '', surface = '') {
    const form = normalize(surface);
    const word = normalize(lemma) || form;
    let sound = normalizeReading(reading);
    if (!word) return null;
    let readings = words.get(word);
    if (!readings && word.length > 2 && word.endsWith('する')) {
      readings = words.get(word.slice(0, -2));
      if (!sound.endsWith('する')) sound = lemmaReading(word, sound, form);
      sound = sound.replace(/する$/, '');
    } else if (sound && !readings?.has(sound)) {
      sound = lemmaReading(word, sound, form);
    }
    if (!readings) return null;
    if (sound) return readings.get(sound)?.level ?? null;
    const grades = new Set([...readings.values()].map(row => row.level));
    return grades.size === 1 ? grades.values().next().value : null;
  };
}
