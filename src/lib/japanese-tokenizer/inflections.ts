const verbText = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]+$/u;
const ichidanStem = /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ\p{Script=Han}]$/u;

// Intl.Segmenter supplies boundaries but no part of speech. These whole-token
// particles and connectives also stop the inflection matcher from absorbing them.
const functionBoundaries = new Set([
  "は", "が", "を", "へ", "と", "も", "の", "や", "よね", "ぞ", "ぜ",
  "から", "まで", "より", "ので", "のに", "けど", "けれど", "けれども", "のですが", "ながら", "つつ",
  "でも", "ても", "では", "には", "とは", "へは", "だって", "って", "とか", "やら", "だの",
  "だけ", "しか", "ばかり", "さえ", "すら", "こそ", "ほど", "くらい", "ぐらい", "のみ", "など", "なんか", "なんて",
  "について", "にとって", "によって", "において", "に対して", "に関して", "として", "にかけて", "にもかかわらず",
  "そして", "しかし", "ですが", "だが", "だから", "ですから", "ですので", "そのため", "それで", "それから", "それでも",
  "ところが", "ところで", "そこで", "すると", "したがって", "よって", "したがいまして", "つまり", "すなわち", "なぜなら",
  "また", "または", "あるいは", "もしくは", "および", "ならびに", "それとも", "しかも", "ただし", "なお", "さて", "もし", "もしも",
  "なので", "なのに", "だけど", "なら", "です", "でした", "でしたら", "だった",
]);

// Some particles can also be the last part of a conjugation, such as the で
// in 読んで or the な in 書くな. Filter them after joining the complete verb.
const standaloneFunctionWords = new Set(["に", "で", "か", "な", "ね", "よ", "さ", "し", "て", "た", "だ", "ば", "たら", "たり", "ず", "ぬ"]);

// A separate って can mark a topic (猫って), or belong to a verb (言って).
// Recognize the latter for common verb stems, including compounds such as 持ち帰って.
const sokuonKanjiStems = new Set("行待知使言買飼帰作思会合取撮採乗載踊祈守売振降歌笑払洗習拾切貼張走立打勝持入減太残困怒座寄扱測計当渡送通違失疑願祝迷向追救誓負");
const sokuonStemEndings = ["曲が", "上が", "下が", "始ま", "終わ", "変わ", "分か", "わか", "かえ", "もら", "うた", "がんば"];
const shortSokuonStems = new Set(["あ", "い", "や", "な"]);

function canJoinSokuon(word: string): boolean {
  return sokuonKanjiStems.has(word.slice(-1)) || shortSokuonStems.has(word) || sokuonStemEndings.some(stem => word.endsWith(stem));
}

export function isJapaneseFunctionWord(word: string): boolean {
  return functionBoundaries.has(word) || standaloneFunctionWords.has(word);
}

const suruForms = ["します", "しない", "して", "した", "しなかった", "される", "させる", "させられる", "しよう", "しろ", "せよ", "するな", "すれば", "したら", "したり", "したい", "しなくて", "しないで", "せず", "せぬ"];
const kuruForms = [
  ["来ます", "きます"], ["来ない", "こない"], ["来て", "きて"], ["来た", "きた"], ["来なかった", "こなかった"],
  ["来られる", "こられる"], ["来させる", "こさせる"], ["来させられる", "こさせられる"], ["来よう", "こよう"],
  ["来い", "こい"], ["来るな", "くるな"], ["来れば", "くれば"], ["来たら", "きたら"], ["来たり", "きたり"],
  ["来たい", "きたい"], ["来なくて", "こなくて"], ["来ないで", "こないで"], ["来ず", "こず"], ["来ぬ", "こぬ"],
];

const irregularForms = new Map<string, readonly string[]>([
  ...suruForms.map(form => [form, ["する"]] as const),
  ["できる", ["する"]],
  ...kuruForms.flatMap(([kanji, kana]) => [[kanji, ["来る"]], [kana, ["来る", "くる"]]] as const),
  ...["行", "い"].flatMap(stem => ["って", "った", "ったら", "ったり"].map(end => [stem + end, [stem + "く"]] as const)),
]);

const attachableSuruForms = new Set(["される", "させる", "させられる"]);
const standaloneIrregular = (word: string) => irregularForms.has(word) && !attachableSuruForms.has(word);

const godanRows = [
  ["う", "わ", "い", "え", "お", "って", "った"], ["く", "か", "き", "け", "こ", "いて", "いた"],
  ["ぐ", "が", "ぎ", "げ", "ご", "いで", "いだ"], ["す", "さ", "し", "せ", "そ", "して", "した"],
  ["つ", "た", "ち", "て", "と", "って", "った"], ["ぬ", "な", "に", "ね", "の", "んで", "んだ"],
  ["ぶ", "ば", "び", "べ", "ぼ", "んで", "んだ"], ["む", "ま", "み", "め", "も", "んで", "んだ"],
  ["る", "ら", "り", "れ", "ろ", "って", "った"],
];
const aForms = ["ない", "なかった", "れる", "せる", "せられる", "なくて", "ないで", "ず", "ぬ"];
const iForms = ["ます", "ました", "ません", "ませんでした", "たい"];

interface Ending { surface: string; base: string; ichidan?: boolean }
const endings: Ending[] = godanRows.flatMap(([base, a, i, e, o, te, ta]) => [
  ...aForms.map(end => a + end), ...iForms.map(end => i + end),
  e + "る", e, e + "ば", o + "う", te, ta, ta + "ら", ta + "り", base + "な",
].map(surface => ({ surface, base })));
endings.push(...[
  ...iForms, "ない", "なかった", "て", "た", "られる", "させる", "させられる", "よう", "ろ", "よ",
  "るな", "れば", "たら", "たり", "なくて", "ないで", "ず", "ぬ",
].map(surface => ({ surface, base: "る", ichidan: true })));
endings.sort((left, right) => right.surface.length - left.surface.length);

export function japaneseVerbBases(word: string): string[] {
  if (!verbText.test(word)) return [];
  const candidates = new Set(irregularForms.get(word));
  // A compound such as 勉強しました can use the same ending as する.
  for (const form of suruForms) {
    if (!word.endsWith(form)) continue;
    const noun = word.slice(0, -form.length);
    if (/^[\p{Script=Han}\p{Script=Katakana}々ー]+$/u.test(noun)) candidates.add(noun + "する");
  }
  for (const { surface, base, ichidan } of endings) {
    if (!word.endsWith(surface)) continue;
    const stem = word.slice(0, -surface.length);
    if (stem && (!ichidan || ichidanStem.test(stem))) candidates.add(stem + base);
  }
  candidates.delete(word);
  return [...candidates];
}

interface WordRange { word: string; start: number; end: number }

export function joinJapaneseVerbRanges(text: string, tokens: readonly WordRange[]): WordRange[] {
  const cuts = new Set<number>();
  const boundaries = new Set<number>();
  for (const [index, token] of tokens.entries()) {
    // ICU sometimes puts a preceding particle in the same token as part of an irregular form.
    if (tokens[index - 1]?.end === token.start && /^[はがをにへとでのもや][しせきこく]/u.test(token.word)) {
      const start = token.start + 1;
      const form = [...irregularForms.keys()].filter(form => start + form.length >= token.end && text.startsWith(form, start))
        .sort((left, right) => right.length - left.length)[0];
      if (form) {
        boundaries.add(token.start);
        cuts.add(start);
        cuts.add(start + form.length);
      }
    }
  }
  const terms = !cuts.size ? tokens : tokens.flatMap(token => {
    const stops = [...cuts].filter(cut => cut > token.start && cut < token.end).sort((left, right) => left - right);
    return [...stops, token.end].map((end, index) => {
      const start = stops[index - 1] ?? token.start;
      return { word: text.slice(start, end), start, end };
    });
  });
  const ranges: WordRange[] = [];
  for (let index = 0; index < terms.length; index++) {
    const first = terms[index];
    let last = index;
    // An ending may span several Intl.Segmenter tokens, but stays within a single kana run.
    // The same kana can open an irregular verb, such as します or される.
    const functionStart = isJapaneseFunctionWord(first.word);
    if (!functionStart || first.word === "し" || first.word === "さ") {
      for (let next = index + 1; next < terms.length; next++) {
        const tail = terms[next];
        if (tail.start !== terms[next - 1].end || boundaries.has(tail.start) || !/^[\p{Script=Hiragana}]+$/u.test(tail.word)
          || (functionBoundaries.has(tail.word) && tail.word !== "って") || tail.end - first.end > 9) break;
        const ending = text.slice(first.end, tail.end);
        if (ending.startsWith("って") && !canJoinSokuon(first.word)) break;
        if (ending === "だ" && !/\p{Script=Han}[いん]$/u.test(first.word)) break;
        const combined = text.slice(first.start, tail.end);
        if (last !== index && standaloneIrregular(text.slice(terms[last].end, tail.end))) break;
        if (irregularForms.has(combined) || !functionStart && !standaloneIrregular(ending) && japaneseVerbBases(combined).length) last = next;
      }
    }
    const end = terms[last].end;
    ranges.push(last === index ? first : { word: text.slice(first.start, end), start: first.start, end });
    index = last;
  }
  return ranges;
}

// Local fallback for text added after compilation, and manually selected phrases.
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
export const lookupLetters = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}]/u;

export function japaneseWordRanges(text: string) {
  return joinJapaneseVerbRanges(text, wordRanges(text)).filter(({ word }) => !isJapaneseFunctionWord(word));
}

function wordRanges(text: string) {
  if (!segmenter) {
    // Older browsers can still look up runs of Japanese characters or romaji.
    return Array.from(text.matchAll(/[\p{Script=Han}々〆]+\p{Script=Hiragana}*|\p{Script=Hiragana}+|[\p{Script=Katakana}ー]+|\p{Script=Latin}+/gu)).flatMap(({ 0: word, index }) => {
      const end = index + word.length;
      const particle = word.match(/^([\p{Script=Han}々〆]+)([はがをにへともやの])$/u);
      if (!particle) return [{ word, start: index, end }];
      return [{ word: particle[1], start: index, end: end - 1 }, { word: particle[2], start: end - 1, end }];
    });
  }
  return Array.from(segmenter.segment(text))
    .filter(({ isWordLike, segment }) => isWordLike && lookupLetters.test(segment))
    .map(({ segment, index }) => ({ word: segment, start: index, end: index + segment.length }));
}
