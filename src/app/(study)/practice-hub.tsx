"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useStudyRouter } from "@/components/v11-link";
import ClassicLink from "next/link";
import Link from "@/components/v11-link";
import { wohiDictionaryLink } from "@/components/home-resources";
import { attemptTitle, studyDate } from "@/components/study-dashboard";
import { useJlptCards } from "@/components/jlpt-cards";
import { useI18n } from "@/lib/i18n";
import { useStudyClock } from "@/lib/use-study-clock";
import { getStudyRecommendations, getStudyWeeklyReport, jstDay } from "@/lib/study-insights";
import { studyAttemptUrl, studyProgress, studySummary, useStudyHistory, studyModeLabel } from "@/lib/study-store";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import { RANDOM_PERIOD } from "@/data/random-practice";
import { importedBankSummary } from "@/data/bank-catalog";
import { Icon } from "./icons";
import { freshPaper, matchesPaper, resolveSelection, type Selection } from "./selection";
import PaperPicker from "./paper-picker";
import { Mountain, ProgressRing } from "./study-art";
import { useResourcePanel } from "./resource-panel";
import { useDisplayPreferences } from "@/lib/display-preferences";
import SkyFlight from "./sky-flight";
import "./home.css";
import "./paper-picker.css";

const singleColumn = "(max-width: 840px)";
function subscribeToLayout(listener: () => void) {
  const media = window.matchMedia(singleColumn);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export default function PracticeHub() {
  const { t, locale } = useI18n();
  const { design } = useDisplayPreferences();
  const resources = useResourcePanel("home");
  const mobile = useSyncExternalStore(subscribeToLayout, () => window.matchMedia(singleColumn).matches, () => false);
  const router = useStudyRouter();
  const [starting, start] = useTransition();
  const prefs = useUserPreferences();
  const { data, ready, error } = useStudyHistory();
  const now = useStudyClock(data);
  const notices = useJlptCards(now);
  const home = prefs.data.home;

  const { showRecentAttempts = true, showStudySuggestions = true } = home;
  const [picker, setPicker] = useState<Selection["mode"] | null>(null);
  // One-tap drills use the complete bank, independent of the last custom paper.
  const drill = {
    source: importedBankSummary.available ? "imported" : "original",
    level: home.level,
    mode: "practice",
    year: RANDOM_PERIOD,
    type: "vocabulary",
  } as const;
  const { level, levels, options } = resolveSelection(drill);
  const { recent, unfinished, summary, week, advice } = useMemo(() => {
    const attempts = [...data.attempts].sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      unfinished: attempts.filter((a) => a.status === "active"),
      recent: attempts.slice(0, 3),
      summary: studySummary(data, now),
      week: getStudyWeeklyReport(data, now).current,
      advice: getStudyRecommendations(data, now),
    };
  }, [data, now]);

  const drills = options.flatMap((item) =>
    item.value === "all"
      ? []
      : [
          {
            type: item.value,
            label: item.label,
            count: item.count,
            approximate: item.approximate,
            attempt: unfinished.find((a) => matchesPaper(a, { ...drill, level, type: item.value })),
          },
        ],
  );
  const last = showStudySuggestions
    ? unfinished.find((a) => a.level === level || a.level === "混合")
    : undefined;
  const due = advice.dueQuestionIds.length;
  const dueNow = showStudySuggestions && due > 0;
  const focus =
    drills.find((d) => d.count && showStudySuggestions && d.label === advice.suggestedCategory) ??
    drills.find((d) => d.count && d.type === home.type) ??
    drills.find((d) => d.count) ??
    drills[0];
  const readyToStart = ready && prefs.ready && !starting;
  const answered = last ? studyProgress(last).done : 0;
  const total = last ? last.questions.length : dueNow ? due : focus.count;
  const title = t(last ? "继续学习" : dueNow ? "今日复习" : "今日速练");
  const topic = last ? `${t(last.level)} ${t(last.typeLabel)}` : dueNow ? t("待复习") : `${level} ${t(focus.label)}`;
  const quantity = (count: number, approx = false) => t(approx ? "约 {0} 题" : "{0} 题", { 0: count });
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

  function open(url: string, paper?: Selection) {
    if (!readyToStart) return;
    if (paper) setUserPreferences("home", paper);
    start(() => router.push(url));
  }
  function practice(item: (typeof drills)[number]) {
    if (item.attempt) open(studyAttemptUrl(item.attempt));
    else if (item.count) open(freshPaper({ ...drill, level, type: item.type }));
  }
  function launch() {
    if (last) open(studyAttemptUrl(last));
    else if (dueNow) open("/favorites/practice?view=due&fresh=1");
    else practice(focus);
  }

  // One launch action drives all four layouts. Only the Tokyo cover needs the wind animation.
  const Cover = design === "10" ? SkyFlight : "section";
  const count = quantity(total, !last && !dueNow && focus.approximate);
  // Keep keyboard and reading order in sync with the visible sections.
  const recentPlacement = mobile ? "sidebar" : design === "7" ? "bottom" : "primary";
  const recentSection = showRecentAttempts && recent.length > 0 && (
    <section className="jl-card jl-recent">
      <div className="jl-split">
        <h2>{t("最近作答")}</h2>
        <Link href="/history">{t("全部记录 →")}</Link>
      </div>
      {recent.map((attempt) => {
        const completed = attempt.status === "completed";
        const { done, total } = studyProgress(attempt);
        return (
          <article key={attempt.id}>
            <Link href={`/history/${encodeURIComponent(attempt.id)}`}>
              <strong>{attemptTitle(attempt, t)}</strong>
              <small>{studyDate(attempt.completedAt ?? attempt.updatedAt, locale)} · {t(studyModeLabel(attempt))} · {done}/{total}</small>
            </Link>
            <Link href={studyAttemptUrl(attempt)}>{t(completed ? "复习 →" : "继续 →")}</Link>
          </article>
        );
      })}
    </section>
  );

  return (
    <main className="jl-wrap jl-hub">
      {(error || prefs.error) && <p role="alert">{t(error ?? prefs.error)}</p>}
      <div className="jl-columns" data-suggestions={showStudySuggestions}>
        <div className="jl-stack jl-primary">
          <Cover className="jl-sky">
            <Mountain />
            <p className="jl-today">
              {now ? dateFormat.format(now) + "　" + dayName.format(now) : "JLPT Practice"}
            </p>
            <p className="jl-kicker">{last ? t("上次练习") : title}</p>
            <h1><span className="jl-title">{title}</span><span className="jl-topic">{topic}</span></h1>
            <p className="jl-sky-note">{topic}　·　{last ? `${answered} / ${total}` : count}</p>
            <ProgressRing done={answered} total={total} label={last ? undefined : count} />
            <button data-feature={last ? "home.continue" : dueNow ? "home.review" : "home.start"} className="jl-launch" type="button" disabled={!readyToStart} onClick={launch}>
              {t(last ? (last.mode === "exam" ? "继续考试" : "继续作答") : dueNow ? "开始复习" : "开始练习")}
              <Icon name="arrow" size={18} />
            </button>
          </Cover>
          <section className="jl-practice">
            <div className="jl-levels" role="group" aria-label={t("日语等级")}>
              {levels.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={l === level}
                  onClick={() => setUserPreferences("home", { level: l })}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="jl-split">
              <h2>{t("专项练习")}</h2>
              <span>
                <Icon name="shuffle" size={16} />
                {t("随机组题")}
              </span>
            </div>
            <div className="jl-drills">
              {drills.map((d) => (
                <button
                  key={d.type}
                  type="button"
                  data-kind={d.type}
                  disabled={!readyToStart || !d.count}
                  onClick={() => practice(d)}
                >
                  <span className="jl-symbol">
                    <Icon name={d.type === "vocabulary" ? "cards" : d.type === "reading" ? "book" : d.type} size={23} />
                  </span>
                  <strong>{t(d.label)}</strong>
                  <small>
                    {d.attempt
                      ? t("继续 {0}/{1}", {
                          0: studyProgress(d.attempt).done,
                          1: d.attempt.questions.length,
                        })
                      : d.count
                        ? quantity(d.count, d.approximate)
                        : "—"}
                  </small>
                  <Icon name="next" size={16} />
                </button>
              ))}
            </div>
            <h2>{t("试卷练习")}</h2>
            <div className="jl-papers">
              {(["practice", "exam"] as const).map((mode) => (
                <button data-feature={`home.${mode}`}
                  key={mode}
                  type="button"
                  disabled={!readyToStart}
                  aria-haspopup="dialog"
                  onClick={() => setPicker(mode)}
                >
                  <span className="jl-symbol"><Icon name={mode === "practice" ? "paper" : "timer"} size={23} /></span>
                  <span>
                    <strong>{t(mode === "practice" ? "按卷练习" : "模拟考试")}</strong>
                    <small>{t(mode === "practice" ? "逐题解析" : "交卷评分")}</small>
                  </span>
                  <Icon name="next" size={18} />
                </button>
              ))}
            </div>
          </section>
          {recentPlacement === "primary" && recentSection}
        </div>
        <aside className="jl-stack jl-sidebar">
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
                <Icon name="back" />
              </i>
              {t("待复习")}
              <span>{quantity(due, false)}</span>
              <Icon name="next" size={17} />
            </Link>
            <Link href="/favorites?view=mistakes">
              <i>
                <Icon name="bookmark" />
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
            <a href={wohiDictionaryLink.href} target="_blank" rel="noopener noreferrer">
              <i>
                <Icon name="book" />
              </i>
              {t(wohiDictionaryLink.label)}
              <span />
              <Icon name="external" size={17} />
            </a>
          </section>
          {recentPlacement === "sidebar" && recentSection}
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
        {recentPlacement === "bottom" && recentSection}
      </div>
      <footer>
        {resources.buttons}
        <ClassicLink href="/old" prefetch={false}>
          {t("返回旧版")}
        </ClassicLink>
      </footer>
      {resources.panel}
      {picker && (
        <PaperPicker
          data={data}
          initial={{ ...home, mode: picker }}
          busy={starting}
          onStart={open}
          onDismiss={() => setPicker(null)}
        />
      )}
      {starting && !picker && (
        <div role="status" className="jl-opening">
          {t("正在打开")}
        </div>
      )}
    </main>
  );
}
