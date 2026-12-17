// Node entry point. Run the IPADIC Viterbi search over the entire sentence
// before choosing the lexical ranges that make useful dictionary targets.
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import kuromoji from 'kuromoji';
import { idiomEntries } from '../frequency-idioms.mjs';
import { createLevelResolver, createReadingResolver } from './levels.mjs';
import { sentences, visibleAt } from './ranges.mjs';

const dictionary = dirname(createRequire(import.meta.url).resolve('kuromoji/dict/base.dat.gz'));
const content = new Set(['名詞', '動詞', '形容詞', '副詞', '連体詞', '感動詞']);
const auxiliaries = new Set(['ない', 'ぬ', 'ん', 'たい', 'た', 'ます', 'う', 'れる', 'られる', 'せる', 'させる', 'です', 'まい']);
const skipNouns = new Set(['非自立', '接尾', '数', '特殊']);
const suffixes = new Set(['性', '化', '的', '者', '家', '機', '用', '室', '費', '店', '所', '員', '館', '局', '会', '部', '力', '書', '品', '法', '率', '場', '制', '業', '料', '器', '型', '欄']);
const grammar = new Set(['ため', 'こと', 'もの', 'ところ', 'よう', 'はず', 'わけ', 'つもり', 'まま', 'ほど', 'くらい', 'ぐらい', 'だけ', 'まで', 'および', 'または', 'しかし', 'そして', 'また', 'つまり', 'なお', 'もし', 'もしも', 'じゃ', 'って', 'ので', 'のに', 'という']);
const connectors = ['にもかかわらず', 'にも関わらず', 'に関して', 'に対して', 'にとって', 'によって', 'において', 'について', 'として', 'そのため', 'したがって', 'それでも', 'それから', 'それとも', 'ところが', 'あるいは', 'もしくは', 'なぜなら', 'ならびに'];
const phrases = new Map(idiomEntries.flatMap(({ label, forms }) => forms.map(form => [form, label])));
const phraseStarts = new Set([...phrases.keys()].map(s => s[0]));
// These frequent kana spellings are listed under kanji in the reference
// tables. Restrict the alias to verbs; きた as a noun must still mean 北.
const verbSpellings = new Map(Object.entries({
  ある: '有る', できる: '出来る', いう: '言う', いただく: '頂く', くださる: '下さる', くる: '来る',
}));
const pronounSpellings = new Map(Object.entries({
  わたし: '私', みんな: '皆', いつ: '何時', どこ: '何処', ぼく: '僕', あなた: '貴方',
  なに: '何', なん: '何', だれ: '誰', われわれ: '我々', これら: 'これ', それら: 'それ',
}));
// IPADIC sometimes splits even basic nouns written entirely in hiragana
// (がく + せい, がっ + こう). Require a complete noun boundary on both sides.
const kanaNouns = new Map(Object.entries({
  がくせい: '学生', せんせい: '先生', がっこう: '学校', なまえ: '名前', だいがく: '大学',
}));
// IPADIC treats these potential forms as separate verbs. Do not apply a
// general -eru replacement to independent verbs such as 開ける and 変える.
const potentials = new Map(Object.entries({
  書ける: '書く', 読める: '読む', 行ける: '行く', 話せる: '話す', 歩ける: '歩く', 泳げる: '泳ぐ',
  聞ける: '聞く', 走れる: '走る', 待てる: '待つ', 飲める: '飲む', 遊べる: '遊ぶ', 働ける: '働く',
}));
const base = t => t.basic_form && t.basic_form !== '*' ? t.basic_form : t.surface_form;
const lexical = word => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word);

// Compare complete morphological boundaries. A connective inside a longer
// word, or an idiom spanning punctuation, must not consume its neighbours.
function expression(tokens, start) {
  let prefix = '', match;
  for (let i = start; i < tokens.length && i < start + 9; i++) {
    const token = tokens[i];
    if (!lexical(token.surface_form)) break;
    const lemma = phrases.get(prefix + base(token));
    if (lemma) match = { lemma, last: i };
    prefix += token.surface_form;
  }
  return match;
}

function compound(tokens, start, grade) {
  const head = tokens[start];
  let word = head.surface_form, reading = head.reading ?? '', match;
  for (let i = start + 1; i < tokens.length && i <= start + 3; i++) {
    const token = tokens[i];
    if (token.pos !== '名詞' || ['非自立', '代名詞', '数'].includes(token.pos_detail_1)) break;
    word += token.surface_form;
    reading = reading && token.reading ? reading + token.reading : '';
    const level = grade(word, reading);
    const suffix = token.pos_detail_1 === '接尾' && suffixes.has(token.surface_form);
    // Do not greedily join unrelated nouns such as 昨日 + 学校.
    if (level || suffix && i === start + 1 || word === '自動販売機' || word === '日本語能力試験') {
      match = { lemma: word, reading, last: i };
    }
  }
  return match;
}

function predicateEnd(tokens, last) {
  while (last + 1 < tokens.length) {
    const next = tokens[last + 1], prior = tokens[last];
    // IPADIC can parse ていただけません as て/い/た/だけ/ませ/ん.
    if (next.surface_form === 'だけ' && tokens[last+2]?.basic_form === 'ます' &&
      /^[てで]いた$/u.test(tokens.slice(last-2, last+1).map(t => t.surface_form).join(''))) {
      last++;
      continue;
    }
    // After a verb's 連用タ接続, だ / だら marks voiced past tense
    // (読んだ、泳いだら). A copula following a noun must stay separate.
    const join = next.pos === '助動詞' && (auxiliaries.has(base(next))
        || base(next) === 'だ' && prior.conjugated_form === '連用タ接続')
      || next.pos === '動詞' && ['非自立', '接尾'].includes(next.pos_detail_1)
      || next.pos === '形容詞' && next.pos_detail_1 === '非自立'
      || next.pos === '助詞' && (
        next.pos_detail_1 === '接続助詞' && /^(て|で|ば)$/u.test(next.surface_form)
        || next.pos_detail_1 === '並立助詞' && /^(たり|だり)$/u.test(next.surface_form)
        || next.surface_form === 'な' && prior.pos === '動詞' && prior.conjugated_form === '基本形'
      );
    if (!join) break;
    last++;
  }
  return last;
}

function wordAt(tokens, start, grade) {
  const head = tokens[start];
  if (!content.has(head.pos) || !lexical(head.surface_form)) return;
  const idiom = phraseStarts.has(head.surface_form[0]) && expression(tokens, start);
  if (!idiom && (grammar.has(head.surface_form)
    || head.pos === '感動詞' && /^(あ+|え+|お+|ねえ|あの|えっ|えっと|うーん)$/u.test(head.surface_form)
    || head.pos === '名詞' && (skipNouns.has(head.pos_detail_1) || head.pos_detail_2 === '人名')
    || head.pos === '動詞' && head.pos_detail_1 !== '自立')) return;
  const joined = idiom || (head.pos === '名詞' && compound(tokens, start, grade));
  let last = joined ? joined.last : start;
  let lemma = joined ? joined.lemma : base(head);
  let reading = joined ? joined.reading : head.reading;
  let form = joined ? lemma : head.surface_form;
  const next = tokens[last + 1];
  if (tokens[last].pos_detail_1 === 'サ変接続' && next?.pos === '動詞' && ['する', 'できる', '出来る'].includes(base(next))) {
    lemma += 'する';
    if (reading) reading += 'スル';
    form = lemma;
    last++;
  }
  if (tokens[last].pos === '動詞' || tokens[last].pos === '形容詞') {
    last = predicateEnd(tokens, last);
    if (/^(来さ|こさ|来ら)$/u.test(head.surface_form) && /^(せ|れ)/u.test(tokens[start+1]?.surface_form ?? '')) {
      lemma = head.surface_form.startsWith('来') ? '来る' : 'くる';
      reading = 'クル';
    }
    if (potentials.has(lemma)) {
      lemma = potentials.get(lemma);
      reading = '';
    }
  }
  const alias = head.pos === '動詞' ? verbSpellings.get(lemma)
    : head.pos_detail_1 === '代名詞' && pronounSpellings.get(lemma);
  const level = grade(lemma, reading, form) ?? (alias ? grade(alias, lemma.replace(/ら$/, '')) : null);
  return { lemma, level, last };
}

function skipName(sentence, start, ends, i) {
  // Honorifics often follow an out-of-dictionary kana surname in speech.
  // Suppress fragmented names only at boundaries, never a lexical たくさん.
  const match = /^([ぁ-ゖ]{2,5})(さん|くん|ちゃん|先生|様)/u.exec(sentence.slice(start, start + 8));
  if (!match) return;
  const end = ends.indexOf(start + match[0].length, i);
  if (end <= i || match[1].endsWith('の')) return;
  const nameEnd = ends.indexOf(start + match[1].length, i);
  return nameEnd >= i ? nameEnd : end;
}

function kanaNoun(sentence, start, ends, tokens, i, grade) {
  for (const [word, kanji] of kanaNouns) {
    if (!sentence.startsWith(word, start)) continue;
    const last = ends.indexOf(start + word.length, i);
    if (last < i || tokens[last+1] && !['助詞', '助動詞', '記号'].includes(tokens[last+1].pos)) continue;
    return { last, lemma: word, level: grade(kanji, word) };
  }
}

function analyze(sentence, tokenizer, grade) {
  const tokens = tokenizer.tokenize(sentence);
  // Kuromoji positions count Unicode code points. Slices, highlights and DOM
  // ranges all use UTF-16 code units, including punctuation and whitespace.
  let cursor = 0;
  const ends = tokens.map(token => cursor += token.surface_form.length);
  if (tokens.map(t => t.surface_form).join('') !== sentence) throw new Error('Tokenizer lost source characters');
  const result = [];
  for (let i = 0; i < tokens.length;) {
    const start = ends[i] - tokens[i].surface_form.length;
    const prior = tokens[i-1];
    if (!prior || prior.pos === '記号' || prior.pos === '助詞') {
      const name = skipName(sentence, start, ends, i);
      if (name !== undefined) { i = name + 1; continue; }
    }
    const connector = connectors.find(phrase => sentence.startsWith(phrase, start));
    if (connector) {
      const end = ends.indexOf(start + connector.length, i);
      if (end !== -1) { i = end + 1; continue; }
    }
    // In 彼はきます the topic particle is sometimes parsed as part of はく.
    if (prior?.pos_detail_1 === '代名詞' && tokens[i].surface_form === 'はき' && tokens[i+1]?.basic_form === 'ます') {
      i = predicateEnd(tokens, i) + 1;
      const end = ends[i-1];
      result.push({ start: start + 1, end, word: sentence.slice(start + 1, end), lemma: '来る', level: grade('来る', 'くる') });
      continue;
    }
    const noun = (!prior || ['記号', '助詞', '連体詞'].includes(prior.pos)) && kanaNoun(sentence, start, ends, tokens, i, grade);
    const term = noun || wordAt(tokens, i, grade);
    if (!term) { i++; continue; }
    const end = ends[term.last];
    result.push({ start, end, word: sentence.slice(start, end), lemma: term.lemma, level: term.level });
    i = term.last + 1;
  }
  return result;
}

/** Instantiate once, then tokenize arbitrary Japanese text synchronously. */
export async function createJapaneseTokenizer() {
  const tokenizer = await new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath: dictionary }).build((error, value) => error ? reject(error) : resolve(value));
  });
  const grade = createLevelResolver();
  const readingGrade = createReadingResolver();
  return function tokenize(text, level, { reading = false } = {}) {
    const words = [];
    for (const { sentence, offset } of sentences(text)) {
      const tokens = reading && /^[ぁ-ゖーァ-ヶ]+$/u.test(sentence)
        ? [{ start: 0, end: sentence.length, word: sentence, lemma: sentence, level: readingGrade(sentence) }]
        : analyze(sentence, tokenizer, grade);
      for (const token of tokens) {
        if (visibleAt(token.level, level)) words.push({ ...token, start: token.start + offset, end: token.end + offset });
      }
    }
    return words;
  };
}
