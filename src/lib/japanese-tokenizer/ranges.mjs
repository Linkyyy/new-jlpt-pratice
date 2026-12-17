// The same boundaries are used to build the index and to project its ranges
// onto a passage, a sentence in the translation reader, or a subtitle.
export function* sentences(text) {
  for (const match of text.matchAll(/[^。！？!?\r\n]+/gu)) {
    const sentence = match[0].trim();
    if (!sentence || /^(?:听力第\s*\d+\s*题：请听音频|请选择第\s*\d+\s*题的答案|选项\s*\d+（以音频为准）)/u.test(sentence)) continue;
    yield { sentence, offset: match.index + match[0].indexOf(sentence) };
  }
}

export function visibleAt(grade, level) {
  return !level || !grade || Number(grade[1]) <= Number(level[1]);
}

// Keep the exam text out of the downloadable lookup index. The compiler
// checks for collisions within each paper before publishing its file.
export function sentenceKey(sentence) {
  let hash = 2166136261;
  for (let i = 0; i < sentence.length; i++) hash = Math.imul(hash ^ sentence.charCodeAt(i), 16777619);
  return sentence.length + '-' + (hash >>> 0).toString(36);
}
