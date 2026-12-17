/** Local dates or local times to the minute, as published by the test organizer. */
export type JlptRegistration = {
  region: "CN" | "JP";
  session: string;
  start: string;
  end: string;
};

export type JlptNotices = {
  /** Keys are the exam month (YYYY-MM), values are confirmed dates (YYYY-MM-DD). */
  exams: Record<string, string>;
  results: Record<string, string>;
  registrations?: JlptRegistration[];
};

const day = 86_400_000;

export function activeRegistrations(now: number, session: string, notices?: JlptNotices) {
  return (notices?.registrations ?? []).filter(({ region, session: target, start, end }) => {
    if (target !== session || !start || !end) return false;
    const local = new Date(now + (region === "JP" ? 9 : 8) * 3_600_000).toISOString().slice(0, 16);
    // A date without a published closing time includes the entire last day.
    return local >= start && (end.length === 10 ? local.slice(0, 10) <= end : local < end);
  });
}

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
  const tipStart = new Date(next.date);
  tipStart.setUTCMonth(tipStart.getUTCMonth() - 1);
  const results = new Date(previous.date);
  results.setUTCMonth(results.getUTCMonth() + 1, 1);
  const resultMonth = results.toISOString().slice(0, 7);
  return {
    next, previous, resultMonth,
    showTip: next.days > 0 && today >= tipStart.toISOString().slice(0, 10),
    resultDate: notices?.results[previous.key],
    showEstimate: today.slice(0, 7) <= resultMonth,
  };
}
