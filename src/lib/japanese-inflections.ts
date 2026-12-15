const verbText = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]+$/u;
const ichidanStem = /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ\p{Script=Han}]$/u;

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
    if (!/^[はがをにへとでのもや]$/.test(first.word)) {
      for (let next = index + 1; next < terms.length; next++) {
        const tail = terms[next];
        if (tail.start !== terms[next - 1].end || boundaries.has(tail.start) || !/^[\p{Script=Hiragana}]+$/u.test(tail.word)
          || /^[はがをへとものや]$/.test(tail.word) || tail.end - first.end > 9) break;
        const ending = text.slice(first.end, tail.end);
        const combined = text.slice(first.start, tail.end);
        if (last !== index && standaloneIrregular(text.slice(terms[last].end, tail.end))) break;
        if (irregularForms.has(combined) || !standaloneIrregular(ending) && japaneseVerbBases(combined).length) last = next;
      }
    }
    const end = terms[last].end;
    ranges.push(last === index ? first : { word: text.slice(first.start, end), start: first.start, end });
    index = last;
  }
  return ranges;
}
