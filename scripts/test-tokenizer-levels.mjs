import assert from 'node:assert/strict';
import test from 'node:test';
import { createLevelResolver } from '../src/lib/japanese-tokenizer/levels.mjs';

const grade = createLevelResolver();

test('reference grades cover all levels and normalize kana width and script', () => {
  assert.equal(grade('合意', 'ゴウイ'), 'N1');
  assert.equal(grade('儲かる', 'もうかる'), 'N2');
  assert.equal(grade('理解', 'リカイ'), 'N3');
  assert.equal(grade('美しい', 'ウツクシイ'), 'N4');
  assert.equal(grade('学生', 'ｶﾞｸｾｲ'), 'N5');
  assert.equal(grade('先生', 'センセイ'), 'N5');
  assert.equal(grade('ｶﾒﾗ', 'かめら'), 'N5');
});

test('primary grades win over estimates, with explicit exceptions for supplemental spelling variants', () => {
  assert.equal(grade('面接', 'メンセツ'), 'N2');
  assert.equal(grade('もうかる'), 'N2');
  assert.equal(grade('社員'), 'N4');
  assert.equal(grade('すぐ'), 'N5');
  assert.equal(grade('クラブ'), 'N4');
  assert.equal(grade('入り口', 'イリクチ'), 'N1');
});

test('homographs require evidence and identical readings never transfer across spellings', () => {
  assert.equal(grade('今日', 'キョウ'), 'N5');
  assert.equal(grade('今日', 'コンニチ'), 'N3');
  assert.equal(grade('今日'), null);
  assert.equal(grade('何'), 'N5'); // なに and なん share a grade.
  assert.equal(grade('ダブる', 'ダブル'), 'N1');
  assert.equal(grade('ダブル', 'ダブル'), 'N2');
  assert.equal(grade('デモ', 'デモ'), 'N3');
  assert.equal(grade('でも', 'デモ'), 'N5');
  assert.equal(grade('わく', 'ワク'), null); // Only reviewed for the noun sense.
  assert.equal(grade('欲', 'ヨク'), 'N1');
  assert.equal(grade('よく', 'ヨク'), 'N5');
  assert.equal(grade('学生', 'ガクショウ'), null);
  assert.equal(grade('未知の語', 'センセイ'), null);
  assert.equal(grade(''), null);
});

test('match inflected readings to the lemma, using the surface as a fallback for a missing lemma', () => {
  assert.equal(grade('書く', 'カイ', '書い'), 'N5');
  assert.equal(grade('食べる', 'タベマシタ', '食べました'), 'N5');
  assert.equal(grade('悪い', 'ワルカッタ', '悪かった'), 'N5');
  assert.equal(grade('悪い', 'ニクイ'), 'N1');
  assert.equal(grade('来る', 'キタ', '来た'), 'N5');
  assert.equal(grade('来る', 'コナイ', '来ない'), 'N5');
  assert.equal(grade('来る', 'キタル'), 'N1');
  assert.equal(grade('*', 'センセイ', '先生'), 'N5');
});

test('use the noun for する compounds only when there is no whole-verb reference', () => {
  assert.equal(grade('勉強する', 'ベンキョウスル'), 'N5');
  assert.equal(grade('勉強する', 'ベンキョウシタ', '勉強した'), 'N5');
  assert.equal(grade('理解する', 'リカイ'), 'N3');
  assert.equal(grade('テストする', 'テストシ', 'テストし'), 'N5');
  assert.equal(grade('恋', 'コイ'), 'N3');
  assert.equal(grade('恋する', 'コイシタ', '恋した'), 'N1');
  assert.equal(grade('未登録の語する'), null);
});
