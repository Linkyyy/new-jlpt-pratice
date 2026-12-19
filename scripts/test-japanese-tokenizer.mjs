import assert from 'node:assert/strict';
import test from 'node:test';
import { collectPapers } from '../src/lib/japanese-tokenizer/collect.mjs';
import { createJapaneseTokenizer } from '../src/lib/japanese-tokenizer/index.mjs';
import { lookupBlocks, lookupContexts, parseContent } from '../src/lib/japanese-tokenizer/text.mjs';

const tokenize = await createJapaneseTokenizer();
const words = (text, level) => tokenize(text, level).map(token => token.word);

test('lookup levels follow the source question and retain ungraded lexical words', () => {
  const text = '合意した。儲かった。理解していた。美しくなかった。学生と先生。';
  const all = ['合意した', '儲かった', '理解していた', '美しくなかった', '学生', '先生'];
  assert.deepEqual(tokenize(text).map(token => token.level), ['N1', 'N2', 'N3', 'N4', 'N5', 'N5']);
  for (let n = 1; n <= 5; n++) {
    assert.deepEqual(words(text, 'N' + n), all.slice(0, n === 5 ? all.length : n));
    assert.deepEqual(words('自動販売機で飲み物を買った。', 'N' + n).slice(0, 1), ['自動販売機']);
  }
  assert.deepEqual(words('がくせいはせんせいと一緒に学校へ行きます。', 'N1'), []);
  assert.deepEqual(words('わたしはがっこうへ行きます。', 'N3'), []);
});

test('sentence context disambiguates identical forms, and keeps independent verbs intact', () => {
  const tokens = tokenize('駅に行って、調査を行った。書けなかった。窓を開ける。');
  assert.deepEqual(tokens.map(t => t.lemma), ['駅', '行く', '調査', '行う', '書く', '窓', '開ける']);
  assert.deepEqual(words('すもももももももものうち。'), ['すもも', 'もも', 'もも']);
});

test('group predicate chains, idioms and する nouns with their inflections', () => {
  const text = '読ませられませんでした。説明させられた。変更したら、答えてみてくれる？取り戻したい。気を付けてください。';
  assert.deepEqual(tokenize(text).map(({ word, lemma }) => [word, lemma]), [
    ['読ませられませんでした', '読む'], ['説明させられた', '説明する'],
    ['変更したら', '変更する'], ['答えてみてくれる', '答える'],
    ['取り戻したい', '取り戻す'], ['気を付けてください', '気を付ける'],
  ]);
  assert.deepEqual(tokenize('試験に合格できなかった。', 'N3').map(t => t.lemma), ['合格する']);
  assert.deepEqual(words('読んだ。泳いだら、遊んだり、飲んだり。学生だ。'), ['読んだ', '泳いだら', '遊んだり', '飲んだり', '学生']);
});

test('particles, connective phrases and punctuation separate independent dictionary targets', () => {
  const text = '花だけ見た。猫についての本を読んでから、犬って面白いと思った。しかし、猫には言っていない。みかんだ。';
  assert.deepEqual(words(text), ['花', '見た', '猫', '本', '読んで', '犬', '面白い', '思った', '猫', '言っていない', 'みかん']);
  assert.deepEqual(words('そして、しかし。でも、なので。では、したがって。から、まで、だけ。'), []);
  assert.deepEqual(words('听力第 67 题：请听音频后选择答案。'), []);
});

test('a pronunciation choice is a single unit, and homophones with different levels stay available', () => {
  const read = text => tokenize(text, 'N1', { reading: true });
  assert.deepEqual(read('がくせい'), []);
  assert.equal(read('せんせい')[0].level, null); // 先生 / 専制
  assert.deepEqual(read('ばんろう').map(t => t.word), ['ばんろう']);
  assert.deepEqual(words('せんせいはがくせいに聞いた。', 'N1'), []);
});

test('the paper compiler keeps pronunciation options, reading texts and listening cues together', async () => {
  const papers = await collectPapers();
  const { texts, readings } = papers.get('202607-N1');
  for (const choice of ['ばんろう', 'ほんりょう', 'ほんろう', 'ばんりょう']) {
    assert.ok(readings.has(choice) && texts.has(choice));
  }
  assert.ok(texts.has('相手チームの多彩な攻撃に翻弄された。'));
  assert.ok([...texts].some(text => text.includes('アンケート用紙を作ってもらった')));
  assert.ok([...texts].some(text => text.includes('主観') && text.includes('直観')));
  assert.ok(papers.get('202607-N2').readings.size > 0);
  assert.ok(papers.get('202512-N3').readings.size > 0);
  // These instructions say 「ひらがなで どう かきますか」 and 「どう よみますか」.
  for (const [paper, choices, translatedParagraph] of [
    ['201007-N4', ['じぷん', 'じぶん', 'じいぷん', 'じいぶん'], 'さくらデパートのヨウさんから電話がありました。'],
    ['201212-N5', ['すい', 'ずい', 'みず', 'みす'], '電車の　きっぷを　買ってきました。'],
  ]) {
    const { texts, readings } = papers.get(paper);
    assert.ok(texts.has(translatedParagraph), paper);
    for (const choice of choices) assert.ok(readings.has(choice) && texts.has(choice), `${paper} ${choice}`);
  }
});

test('range offsets are UTF-16 indices into the exact source across lines and emoji', () => {
  const text = '  📝「取り戻した」！\r\n 学生 が勉強していた。';
  const tokens = tokenize(text);
  let end = 0;
  for (const token of tokens) {
    assert.ok(token.start >= end);
    assert.equal(text.slice(token.start, token.end), token.word);
    end = token.end;
  }
  assert.deepEqual(tokens.map(t => t.word), ['取り戻した', '学生', '勉強していた']);
});

test('inline markup shares a lexical context while ruby readings and separate cells do not', () => {
  const html = '<p><u>取り戻</u>した。<ruby>学生<rt>がくせい</rt></ruby>です。</p>' +
    '<script>ignored()</script><table><tr><td>猫</td><td>犬</td></tr></table>';
  assert.deepEqual(lookupBlocks(html, true), ['取り戻した。学生です。', '猫', '犬']);
  const nodes = parseContent(html);
  const contexts = lookupContexts(nodes);
  const [underline, tail, ruby] = nodes[0].children;
  assert.equal(contexts.get(underline.children[0]).start, 0);
  assert.equal(contexts.get(tail).start, 3);
  assert.equal(contexts.has(ruby.children[1].children[0]), false);
  assert.deepEqual(words(contexts.get(tail).text, 'N1'), ['取り戻した']);
});
