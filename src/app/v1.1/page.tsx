"use client";

import { useMemo, useTransition } from "react";
import { useStudyRouter } from "@/components/v11-link";
import ClassicLink from "next/link";
import Link from "@/components/v11-link";
import { AttemptCard } from "@/components/study-dashboard";
import { useJlptCards } from "@/components/jlpt-cards";
import { useI18n } from "@/lib/i18n";
import { useStudyClock } from "@/lib/use-study-clock";
import { getStudyRecommendations, getStudyWeeklyReport, jstDay } from "@/lib/study-insights";
import {
  latestStudyAttempt,
  questionTrails,
  studyAttemptUrl,
  studyScore,
  studySummary,
  useStudyHistory,
} from "@/lib/study-store";
import { setUserPreferences, useUserPreferences, type UserPreferences } from "@/lib/user-preferences";
import { questionTypes, type QuestionType } from "@/data/practice-papers";
import { examTimings, getExamDuration, practiceModes, type ExamQuestionCounts } from "@/data/practice-modes";
import {
  bankSources,
  formatPeriod,
  getBankCount,
  getBankLevels,
  getBankPeriods,
  importedBankSummary,
} from "@/data/bank-catalog";
import {
  createRandomPeriod,
  isRandomPeriod,
  RANDOM_PERIOD,
  RANDOM_QUESTION_TARGET,
} from "@/data/random-practice";
import { Icon } from "./icons";
import "./home.css";

type Selection = UserPreferences["home"];
function resolveSelection(input: Selection) {
  const source = importedBankSummary.available ? input.source : "original";
  const levels = getBankLevels(source);
  const level = levels.includes(input.level) ? input.level : levels[0];
  const periods = getBankPeriods(source, level);
  const random = input.year === RANDOM_PERIOD;
  const year = random || periods.includes(input.year) ? input.year : periods[0];
  const options = questionTypes.map((item) => {
    const available =
      random && item.value === "all" ? 0 : getBankCount(source, level, year, item.value).available;
    return {
      ...item,
      count: random ? Math.min(available, RANDOM_QUESTION_TARGET) : available,
      approximate: random && item.value !== "vocabulary" && available > RANDOM_QUESTION_TARGET,
    };
  });
  const active =
    options.find((item) => item.value === input.type && item.count) ??
    options.find((item) => item.count) ??
    options[0];
  return { source, level, levels, periods, year, random, options, active };
}

export default function PracticeHub() {
  const { t, locale } = useI18n();
  const router = useStudyRouter();
  const [starting, start] = useTransition();
  const prefs = useUserPreferences();
  const { data, ready, error } = useStudyHistory();
  const now = useStudyClock(data);
  const notices = useJlptCards(now);
  const home = prefs.data.home;
  const { mode, examTiming = "timed", showRecentAttempts = true, showStudySuggestions = true } = home;
  const { source, level, levels, periods, year, random, options, active } = resolveSelection(home);
  const type = active.value;
  const { resume, recent, summary, week, advice } = useMemo(
    () => ({
      resume: latestStudyAttempt(data),
      recent: [...data.attempts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3),
      summary: studySummary(data, now),
      week: getStudyWeeklyReport(data, now).current,
      advice: getStudyRecommendations(data, now),
    }),
    [data, now],
  );
  const matching = data.attempts
    .filter(
      (a) =>
        a.source === source &&
        a.level === level &&
        a.type === type &&
        a.mode === mode &&
        (mode !== "exam" || (a.examTiming ?? "timed") === examTiming) &&
        (random ? isRandomPeriod(a.year) : a.year === year),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const pending = matching.find((a) => a.status !== "completed");
  const completed = matching.filter((a) => a.status === "completed");
  const best = completed
    .map(studyScore)
    .filter((s) => !s.pendingAnswers && s.maxScore > 0)
    .sort((a, b) => b.score / b.maxScore - a.score / a.maxScore)[0];
  const trails = useMemo(() => questionTrails(data), [data]);
  const completedCount = [...trails].filter(([id, question]) => {
    if (question.level !== level || (active.category && question.category !== active.category)) return false;
    if (random) return id.startsWith("imported:") === (source === "imported");
    return id.startsWith(source === "imported" ? `imported:${year}:${level}:` : `${level}-${year}-`);
  }).length;
  const last = showStudySuggestions ? resume : undefined;
  const due = advice.dueQuestionIds.length;
  const readyToStart = ready && prefs.ready && !starting && !!active.count;
  const sectionCounts: ExamQuestionCounts = {};
  for (const item of options) {
    if (item.category && (type === "all" || item.value === type)) sectionCounts[item.category] = item.count;
  }
  const totalMinutes = getExamDuration(level, sectionCounts, source === "original") / 60;
  const suggested = options.find(
    (o) => o.category && o.category === advice.suggestedCategory && o.count,
  )?.value;
  const quickType = type !== "all" ? type : (showStudySuggestions && suggested) || "vocabulary";
  const focus = options.find((o) => o.value === quickType)!;
  const localeTag = locale === "zh" ? "zh-CN" : locale;
  const dateFormat = new Intl.DateTimeFormat(localeTag, {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
  });
  const dayName = new Intl.DateTimeFormat(localeTag, { timeZone: "Asia/Tokyo", weekday: "long" });
  const weekdays = new Intl.DateTimeFormat(localeTag, {
    timeZone: "Asia/Tokyo",
    weekday: locale === "en" ? "short" : "narrow",
  });
  const today = now ? jstDay(now) : "";
  const visited = new Set(data.activityDays);

  function select(patch: Partial<Selection>) {
    const changed = { ...home, source, level, year, type, ...patch };
    const next = resolveSelection(changed);
    setUserPreferences("home", { ...changed, year: next.year, level: next.level, type: next.active.value });
  }
  function open(url: string) {
    if (readyToStart) start(() => router.push(url));
  }
  function begin(fresh = false, quick?: QuestionType) {
    if (!fresh && pending) return open(studyAttemptUrl(pending));
    const params = new URLSearchParams({
      source,
      level,
      year: random || quick ? createRandomPeriod() : year,
      type: quick ?? type,
      mode: quick ? "practice" : mode,
      fresh: "1",
    });
    if (mode === "exam" && !quick) params.set("timing", examTiming);
    open("/practice?" + params);
  }
  const quantity = (count: number, approx: boolean) => t(approx ? "约 {0} 题" : "{0} 题", { 0: count });
  const dueNow = showStudySuggestions && due > 0;
  const startLabel = pending ? "继续上次" : mode === "exam" ? "进入考试准备" : "开始练习";

  return (
    <main className="jl-wrap jl-hub">
      <section className="jl-landscape">
        <p>
          <Icon name="calendar" size={17} />
          {now ? dateFormat.format(now) + " · " + dayName.format(now) : "JLPT Practice"}
        </p>
        <h1>{t(last ? "欢迎回来，继续学习吧" : "今天想练什么？")}</h1>
        <button
          type="button"
          disabled={!readyToStart}
          onClick={() =>
            last
              ? open(studyAttemptUrl(last))
              : dueNow
                ? open("/favorites/practice?view=due&fresh=1")
                : begin(true, quickType)
          }
        >
          <Icon name={last ? "back" : dueNow ? "bookmark" : "shuffle"} size={18} />
          <span>
            {last
              ? t("继续上次") + " · " + last.level + " " + t(last.typeLabel)
              : dueNow
                ? t("开始复习") + " · " + quantity(due, false)
                : t("随机练习") + " · " + level + " " + t(focus.label)}
          </span>
          <Icon name="arrow" size={17} />
        </button>
      </section>
      {(error || prefs.error) && <p role="alert">{t(error ?? prefs.error)}</p>}
      <div className="jl-columns">
        <div className="jl-stack">
          <form
            className="jl-card jl-builder"
            onSubmit={(e) => {
              e.preventDefault();
              begin();
            }}
            aria-labelledby="builder-title"
          >
            <div className="jl-split">
              <h2 id="builder-title">{t("选择练习")}</h2>
              <div className="jl-mode" role="group" aria-label={t("作答模式")}>
                {practiceModes.map((m) => (
                  <button
                    type="button"
                    key={m.value}
                    aria-pressed={mode === m.value}
                    onClick={() => select({ mode: m.value })}
                  >
                    {t(m.label)}
                  </button>
                ))}
              </div>
            </div>
            <fieldset>
              <legend>{t("日语等级")}</legend>
              <div className="jl-five jl-levels">
                {levels.map((l) => (
                  <button
                    type="button"
                    key={l}
                    className="jl-choice"
                    aria-pressed={l === level}
                    onClick={() => select({ level: l })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="jl-selects">
              <label>
                {t("题库来源")}
                <span>
                  <Icon name="book" size={18} />
                  <select
                    name="source"
                    value={source}
                    onChange={(e) =>
                      select({ source: e.target.value === "original" ? "original" : "imported" })
                    }
                  >
                    {bankSources.map((item) => (
                      <option
                        key={item.value}
                        value={item.value}
                        disabled={item.value === "imported" && !importedBankSummary.available}
                      >
                        {t(item.label)}
                      </option>
                    ))}
                  </select>
                  <Icon name="down" size={17} />
                </span>
              </label>
              <label>
                {t("场次／版本")}
                <span>
                  <Icon name="calendar" size={18} />
                  <select name="year" value={year} onChange={(e) => select({ year: e.target.value })}>
                    <option value={RANDOM_PERIOD}>{t("全部题库随机")}</option>
                    {periods.map((period) => (
                      <option key={period} value={period}>
                        {t(formatPeriod(period))}
                      </option>
                    ))}
                  </select>
                  <Icon name="down" size={17} />
                </span>
              </label>
            </div>
            <fieldset>
              <legend>{t("题目类型")}</legend>
              <div className="jl-five jl-types">
                {options.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className="jl-choice"
                    aria-pressed={type === item.value}
                    disabled={!item.count}
                    onClick={() => select({ type: item.value })}
                  >
                    <Icon name={item.value} size={24} />
                    <strong>{t(item.label)}</strong>
                    <span>{item.count ? quantity(item.count, item.approximate) : "—"}</span>
                    {type === item.value && (
                      <i>
                        <Icon name="check" size={12} />
                      </i>
                    )}
                  </button>
                ))}
              </div>
            </fieldset>
            {random && <p>{t("随机练习仅限单项，共用材料的题目会整组保留。")}</p>}
            {source === "original" && type === "all" && (
              <p>{t("原创卷尚无听力题，整卷估分会标记为不完整。完整整卷请选用户提供题库。")}</p>
            )}
            {mode === "exam" && (
              <div className="jl-timing">
                <Icon name="time" size={18} />
                {examTimings.map((item) => (
                  <label key={item.value}>
                    <input
                      type="radio"
                      name="timing"
                      checked={examTiming === item.value}
                      onChange={() => select({ examTiming: item.value })}
                    />
                    {t(item.label)}
                  </label>
                ))}
                <span>
                  {examTiming === "timed" && !random
                    ? t("训练时长：{0} 分钟", { 0: totalMinutes })
                    : t("交卷后统一判定")}
                </span>
              </div>
            )}
            {pending && (
              <p>
                {t("上次未完成")} ·{" "}
                {t(mode === "exam" ? "已选择 {0}/{1} 题" : "已提交 {0}/{1} 题", {
                  0: mode === "exam" ? Object.keys(pending.answers).length : studyScore(pending).answered,
                  1: pending.questions.length,
                })}
              </p>
            )}
            <div className="jl-go">
              <button type="submit" aria-busy={starting} disabled={!readyToStart}>
                {t(startLabel)}
                <Icon name="arrow" size={21} />
              </button>
              {pending && (
                <button type="button" onClick={() => begin(true)} disabled={!readyToStart}>
                  {t("重新开始")}
                </button>
              )}
            </div>
            {(completedCount > 0 || best) && (
              <details className="jl-trails">
                <summary>
                  {t("本卷历史足迹")} ·{" "}
                  {random
                    ? t("累计已练 {0} 题", { 0: completedCount })
                    : t("累计已练 {0}/{1} 题", { 0: Math.min(completedCount, active.count), 1: active.count })}
                </summary>
                <div>{t("累计完成题目，重复只计一次，非上次进度。")}</div>
                {best && (
                  <div>
                    {t("已完成 {0} 次 · 最佳 {1}/{2}", {
                      0: completed.length,
                      1: best.score,
                      2: best.maxScore,
                    })}
                  </div>
                )}
              </details>
            )}
          </form>
          {showRecentAttempts && recent.length > 0 && (
            <section className="jl-card jl-recent">
              <div className="jl-split">
                <h2>{t("最近作答")}</h2>
                <Link href="/history">{t("全部记录 →")}</Link>
              </div>
              {recent.map((attempt) => (
                <AttemptCard key={attempt.id} attempt={attempt} />
              ))}
            </section>
          )}
        </div>
        <aside className="jl-stack">
          <section className="jl-card jl-week">
            <div className="jl-split">
              <h2>{t("本周学习")}</h2>
              <Link href="/history/reports?period=week">
                {t("周报")}
                <Icon name="next" size={15} />
              </Link>
            </div>
            <div className="jl-days">
              {week.days.map((day) => {
                const date = jstDay(day.date),
                  done = visited.has(date);
                return (
                  <div
                    key={date}
                    aria-current={today === date ? "date" : undefined}
                    title={date}
                    data-done={done}
                  >
                    <span>{weekdays.format(day.date)}</span>
                    <b>
                      {done ? (
                        <>
                          <Icon name="check" size={16} />
                          <span className="sr-only">{t("已完成")}</span>
                        </>
                      ) : now ? (
                        Number(date.slice(-2))
                      ) : (
                        "–"
                      )}
                    </b>
                  </div>
                );
              })}
            </div>
            <div className="jl-numbers">
              <div>
                <strong>{week.answered}</strong>
                {t("本周答题")}
              </div>
              <div>
                <strong>{week.answered ? week.accuracy + "%" : "—"}</strong>
                {t("正确率")}
              </div>
              <div>
                <strong>
                  {summary.streak}
                  <small>{t("天")}</small>
                </strong>
                {t("连续学习")}
              </div>
            </div>
          </section>
          <section className="jl-card jl-tools">
            <h2>{t("复习与工具")}</h2>
            <Link href="/favorites?view=due">
              <i>
                <Icon name="time" />
              </i>
              {t("待复习")}
              <span>{quantity(due, false)}</span>
              <Icon name="next" size={17} />
            </Link>
            <Link href="/favorites?view=mistakes">
              <i>
                <Icon name="back" />
              </i>
              {t("错题本")}
              <span>{t("查看错题")}</span>
              <Icon name="next" size={17} />
            </Link>
            <Link href="/frequency" prefetch={false}>
              <i>
                <Icon name="chart" />
              </i>
              {t("题库词频统计")}
              <span />
              <Icon name="next" size={17} />
            </Link>
          </section>
          {showStudySuggestions && notices.length > 0 && (
            <section className="jl-card jl-notices">
              <h2>{t("考试日程")}</h2>
              {notices.map((n) => (
                <a key={n.label} target="_blank" rel="noreferrer" href={n.href}>
                  <span>
                    {n.label}
                    <strong>{n.title}</strong>
                    <small>{n.detail}</small>
                  </span>
                  <Icon name="external" size={17} />
                </a>
              ))}
            </section>
          )}
        </aside>
      </div>
      <footer>
        <Link href="/settings/help">{t("说明与帮助")}</Link>
        <Link href="/settings/tools">{t("更多的工具")}</Link>
        <ClassicLink href="/" prefetch={false}>
          {t("返回旧版")}
        </ClassicLink>
      </footer>
    </main>
  );
}
