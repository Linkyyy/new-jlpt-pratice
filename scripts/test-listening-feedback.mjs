import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, dependencies = {}, window = {}) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const compilerOptions = { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions }).outputText, {
    exports, window, require: name => dependencies[name] ?? require(name),
  });
  return exports;
}

const richContent = load('components/rich-content.tsx', {
  './japanese-dictionary': {},
  '@/lib/japanese-tokenizer/text.mjs': require('../src/lib/japanese-tokenizer/text.mjs'),
});
const grammar = load('data/grammar-answers.ts', { '@/components/rich-content': richContent });
const { translate } = load('lib/i18n/translate.ts', { './messages': load('lib/i18n/messages.ts') });
const options = [{ id: 'A', text: '①' }, { id: 'B', text: '<b>コース2</b><br>' }];
const first = { item: { id: 'a', richText: true, options, correctOptionId: 'B' }, index: 28 };
const second = { item: { id: 'b', richText: true, options, correctOptionId: 'A' }, index: 29 };
const answer = (selectedOptionId, submitted = true) => ({ selectedOptionId, submitted });

// One fixture represents one visit to a question, including draft and submit renders.
function visit(group, locale = 'zh') {
  const state = [];
  let cursor, cleanup, timer, close, visible;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
      return [state[i], value => { state[i] = value; }];
    },
    useEffect(effect, [next]) {
      if (next === visible) return;
      cleanup?.();
      visible = next;
      cleanup = effect();
    },
  };
  const window = {
    setTimeout(callback, delay) { assert.equal(delay, 5000); timer = callback; return 1; },
    clearTimeout() { timer = undefined; },
  };
  const { default: Feedback } = load('app/practice/listening-feedback.tsx', {
    react, '@/data/grammar-answers': grammar, '@/lib/i18n': { useI18n: () => ({ t: key => translate(key, locale) }) },
  }, window);
  return {
    render(answers) {
      cursor = 0;
      const element = Feedback({ group, answers });
      close = element.props.children.find(child => child?.type === 'button')?.props.onClick;
      return renderToStaticMarkup(element);
    },
    dismiss: () => close(),
    expire: () => timer(),
    leave: () => cleanup?.(),
    hasTimer: () => Boolean(timer),
  };
}

test('manual listening submission shows an accessible result once and clears it on dismissal', () => {
  const view = visit([first]);
  const submitted = { a: answer('A') };
  assert.doesNotMatch(view.render({ a: answer('A', false) }), /正确答案|コース2|关闭提示/);
  assert.equal(view.hasTimer(), false);
  const html = view.render(submitted);
  assert.match(html, /role="status".*回答错误.*正确答案：2.*コース2.*关闭提示/);
  assert.doesNotMatch(html, /<dialog|<b>|&lt;b/);
  view.dismiss();
  assert.doesNotMatch(view.render(submitted), /正确答案|コース2/);
  assert.equal(view.hasTimer(), false);
});

test('immediate grading expires, cleans up on navigation and stays silent on restored submissions', () => {
  const submitted = { a: answer('B') };
  for (const locale of ['ja', 'en']) {
    const view = visit([first], locale);
    view.render({});
    assert.match(view.render(submitted), locale === 'ja' ? /正解.*正解：2/ : /Correct.*Correct answer: 2/);
    if (locale === 'ja') {
      view.expire();
      assert.doesNotMatch(view.render(submitted), /コース2/);
    } else view.leave();
    assert.equal(view.hasTimer(), false);
    assert.doesNotMatch(visit([first]).render(submitted), /正确答案|回答正确|コース2/);
  }
});

test('shared recordings wait for the whole group and show only newly graded answers in paper order', () => {
  const group = [first, second], view = visit(group);
  const submitted = { a: answer('A'), b: answer('A') };
  view.render({});
  assert.doesNotMatch(view.render({ a: answer('A'), b: answer('A', false) }), /正确答案|コース2/);
  const html = view.render(submitted);
  assert.match(html, /#29.*回答错误.*正确答案：2.*#30.*回答正确.*正确答案：1/);
  assert.doesNotMatch(html, /①/);
  const restored = visit(group);
  restored.render({ a: answer('A') });
  assert.doesNotMatch(restored.render(submitted), /#29|コース2/);
});

test('ungraded questions never report a wrong answer or expose a review-only key', () => {
  const view = visit([{ ...first, item: { ...first.item, correctOptionId: null, reviewOptionId: 'B' } }]);
  view.render({});
  const html = view.render({ a: answer('A') });
  assert.match(html, /未计分/);
  assert.doesNotMatch(html, /回答错误|正确答案|コース2/);
});
