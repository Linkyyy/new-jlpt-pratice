/** Combine a spoken number with the first sentence of its answer, keeping
 * the answer's speaker, translations and end time. Work on one MP3 at a time.
 * @template {{type: string, text: string, start_ms: number, ask_no?: number}} T
 * @param {T[]} rows
 * @param {number} section
 * @param {string} level
 * @returns {(T & {optionNumber?: number})[]}
 */
export function listeningLines(rows, section, level) {
  // Shared recordings have printed choices. Their spoken numbers introduce questions.
  if (section < 3 || rows.some(row => row.ask_no)) return rows;
  const threeChoices = section === 4 || (section === 5 && level === 'N3');
  // Each four-choice answer has a single body after import. Three-choice
  // dialogues can have multiple sentences per reply: number only the first.
  const multiSentence = threeChoices && rows.filter(row => row.type === 'option').length > 3;
  const lines = [];
  let number = 0;
  for (let i = 0; i < rows.length; i++) {
    // The recognizer sometimes emits two adjacent markers for a single number.
    let body = i;
    while (rows[body]?.type === 'option_number') body++;
    const row = rows[body];
    if (row?.type !== 'option' || (multiSentence && body === i && number > 0)) {
      lines.push(rows[i]);
      continue;
    }
    // Keep digits belonging to the answer (モデル1, 3時間). Corrections for
    // stray numbers in the source and its translations are made on import.
    lines.push({ ...row, text: row.text.replace(/^\.\s*/u, ''), start_ms: rows[i].start_ms, optionNumber: ++number });
    i = body;
  }
  return lines;
}
