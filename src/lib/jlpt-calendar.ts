/** Keys are the exam month (YYYY-MM), values are confirmed dates (YYYY-MM-DD). */
export type JlptNotices = {
  exams: Record<string, string>;
  results: Record<string, string>;
};

const day = 86_400_000;

/** Both the input and the official calendar use Japanese calendar days. */
export function jlptCalendar(today: string, notices?: JlptNotices) {
  const year = Number(today.slice(0, 4));
  const sessions = [year - 1, year, year + 1].flatMap(y => [7, 12].map(month => {
    const first = new Date(Date.UTC(y, month - 1, 1));
    const key = first.toISOString().slice(0, 7);
    const confirmed = notices?.exams[key];
    // The usual first Sunday is only a planning estimate until a date is published.
    first.setUTCDate(1 + (7 - first.getUTCDay()) % 7);
    const date = confirmed ?? first.toISOString().slice(0, 10);
    return { key, date, confirmed: Boolean(confirmed), days: (Date.parse(date) - Date.parse(today)) / day };
  }));
  const nextIndex = sessions.findIndex(session => session.days >= 0);
  const next = sessions[nextIndex];
  const previous = sessions[nextIndex - 1];
  const results = new Date(previous.date);
  results.setUTCMonth(results.getUTCMonth() + 1, 1);
  const resultMonth = results.toISOString().slice(0, 7);
  return {
    next, previous, resultMonth,
    resultDate: notices?.results[previous.key],
    showEstimate: today.slice(0, 7) <= resultMonth,
  };
}
