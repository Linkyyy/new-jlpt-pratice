import type { JlptNotices } from "./jlpt-calendar";

// The Japanese site also puts dates in image alt text and uses furigana.
function noticeText(html: string) {
  return html.replace(/<(script|style|rt)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<img\b[^>]*?\balt=["']([^"']*)["'][^>]*>/gi, "$1")
    .replace(/<[^>]*>|&nbsp;|\s/gi, "").normalize("NFKC");
}

/** Ignore unrelated timestamps, such as publication dates and registration deadlines. */
export function readJlptNotices(pages: string[]): JlptNotices {
  const exams: Record<string, string> = {};
  const results: Record<string, string> = {};
  for (const html of pages) {
    const text = noticeText(html);
    for (const match of text.matchAll(/(20\d\d)年(\d{1,2})月(\d{1,2})日/g)) {
      const [year, month, date] = match.slice(1).map(Number);
      const value = new Date(Date.UTC(year, month - 1, date));
      if (value.getUTCMonth() !== month - 1) continue;
      const iso = value.toISOString().slice(0, 10);
      const before = text.slice(Math.max(0, match.index - 110), match.index);
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 55);
      if ((month === 7 || month === 12) && value.getUTCDay() === 0 &&
          (/(?:試験日|試験実施日|試験日程)(?:は|:)?$/.test(before) || /^(?:\(日(?:曜日)?\))?に(?:日本語能力)?試験を実施/.test(after))) {
        exams[iso.slice(0, 7)] = iso;
      }
      if (month !== 1 && month !== 8) continue;
      const sessionYear = month === 1 ? year - 1 : year;
      const sessionMonth = month === 1 ? 12 : 7;
      const session = new RegExp(`${sessionYear}年(?:${sessionMonth}月|第${month === 1 ? 2 : 1}回)`);
      // Require the matching session and the start of online result access in the same notice.
      const sentence = before.slice(before.lastIndexOf("。") + 1);
      if (session.test(sentence) && /試験結果|合否結果/.test(sentence) && !/申込|申し込|受付|締切|未定/.test(sentence) &&
          /^(?:\(.{1,4}\))?(?:日本時間)?(?:午前|午後)?(?:\d{1,2}(?:時(?:\d+分)?|:\d{2}))?(?:\(日本時間\))?(?:から|より|に発表|~)/.test(after)) {
        results[`${sessionYear}-${month === 1 ? "12" : "07"}`] = iso;
      }
    }
  }
  return { exams, results };
}

export function resultArticle(html: string) {
  for (const link of html.matchAll(/<a\b[^>]*?\shref=["'](?:https:\/\/www\.jlpt\.jp\/|(?:\.\/|\/)?)(topics\/[\d_-]+\.html)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (/試験結果|合否結果/.test(noticeText(link[2]))) return link[1];
  }
}
