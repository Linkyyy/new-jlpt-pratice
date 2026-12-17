import type { JlptNotices, JlptRegistration } from "./jlpt-calendar";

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

type Region = JlptRegistration["region"];

const registrationLabel = {
  JP: /(?:受験)?申(?:し)?込(?:み)?(?:受付)?期間/g,
  CN: /(?:网上报名|考试报名|预[定订]考位(?:和支付考试费)?|报名)(?:(?:起止)?(?:时间|日期|期间)|(?=:))/g,
};

function registrationDate(text: string, defaultYear?: string) {
  const match = /^(?:(20\d{2})年)?(\d{1,2})月(\d{1,2})日(?:\((?:星期|周)?[日月火水木金土一二三四五六天]\))?(?:(午前|午後|上午|下午)?(\d{1,2})(?::(\d{2})|[時时](?:(\d{1,2})分)?))?/.exec(text);
  if (!match) return;
  const [, year = defaultYear, month, day, period, hour, minutes, writtenMinutes] = match;
  if (!year) return;
  const date = new Date(Date.UTC(+year, +month - 1, +day));
  if (date.getUTCMonth() !== +month - 1) return;
  let value = date.toISOString().slice(0, 10);
  if (hour !== undefined) {
    const minute = Number(minutes ?? writtenMinutes ?? 0);
    if (+hour > 23 || minute > 59 || (period && (+hour < 1 || +hour > 12))) return;
    const h = period ? +hour % 12 + (/午後|下午/.test(period) ? 12 : 0) : +hour;
    value += `T${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }
  const rest = text.slice(match[0].length);
  if (/^(?:午前|午後|上午|下午|\d{1,2}[:時时])/.test(rest)) return;
  return { value, year, rest };
}

/** Only use a complete application period. Account creation and fee deadlines are separate. */
export function readRegistration(html: string, region: Region): JlptRegistration | undefined {
  const text = noticeText(html);
  for (const label of text.matchAll(registrationLabel[region])) {
    const preceding = text.slice(Math.max(0, label.index - 250), label.index);
    const session = Array.from(preceding.matchAll(/(20\d{2})年(?:度)?(7月|12月|第1回|第2回)/g)).at(-1);
    const range = text.slice(label.index + label[0].length, label.index + 130)
      .replace(/^(?:は|为|自|从|:|】|\(北京时间\)|\(日本時間\))*/, "");
    const start = registrationDate(range, session?.[1]);
    if (!start) continue;
    const separator = /^(?:起)?(?:～|~|〜|から|至|到|—+|-)/.exec(start.rest);
    if (!separator) continue;
    const end = registrationDate(start.rest.slice(separator[0].length), start.year);
    if (!end || end.year !== start.year || end.value < start.value.slice(0, end.value.length)) continue;
    const month = +start.value.slice(5, 7);
    const exam = month >= 2 && month <= 5 ? "07" : month >= 8 && month <= 10 ? "12" : null;
    if (!exam || end.value.slice(5, 7) >= exam) continue;
    if (session && (session[1] !== start.year || (/^(7月|第1回)$/.test(session[2]) ? "07" : "12") !== exam)) continue;
    return { region, session: start.year + "-" + exam, start: start.value, end: end.value };
  }
}

/** Restrict follow-up requests to announcement paths on the same organizer's site. */
export function registrationArticle(html: string, region: Region): string | undefined {
  for (const match of html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = noticeText(match[2]);
    if (region === "JP" && /受験申(?:し)?込|試験案内/.test(title)) {
      const path = /^(?:https:\/\/info\.jees-jlpt\.jp\/|\/?)([a-z\d_-]+(?:\/[a-z\d_-]+)*(?:\/|\.html)?)$/i.exec(match[1]);
      if (path) return "https://info.jees-jlpt.jp/" + path[1];
    }
    if (region === "CN" && /报名(?:工作|有关事项|安排)?的?(?:通知|公告|即将开始|相关安排)/.test(title)) {
      const path = /^(?:https:\/\/(?:jlpt-main|jlpt)\.neea\.(?:edu\.)?cn)?(\/html1\/report\/\d+\/\d+(?:-\d+)?\.html?)$/i.exec(match[1]);
      if (path) return match[1].startsWith("/") ? "https://jlpt-main.neea.cn" + path[1] : match[1];
    }
  }
}
