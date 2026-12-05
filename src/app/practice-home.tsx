"use client";

import { useRouter } from "next/navigation";
import PracticeStartButton from "@/components/practice-start-button";
import LoadingSkeleton from "@/components/loading-skeleton";
import DisplaySettings from "@/components/display-settings";
import LearningNextCard from "@/components/learning-next-card";
import ActionLabel, { actionButtonClass } from "@/components/action-label";
import { useI18n } from "@/lib/i18n";

import { useMemo, useTransition, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { AttemptCard, studyCard } from "@/components/study-dashboard";
import { questionTrails, studyScore, useStudyHistory } from "@/lib/study-store";
import { questionTypes } from "@/data/practice-papers";
import { examTimings, getExamDuration, getLegacyExamDuration, practiceModes, type ExamQuestionCounts } from "@/data/practice-modes";
import { bankSources, formatPeriod, getBankCount, getBankLevels, getBankPeriods, importedBankSummary } from "@/data/bank-catalog";
import { createRandomPeriod, isRandomPeriod, RANDOM_PERIOD, RANDOM_QUESTION_TARGET } from "@/data/random-practice";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";

const selectClassName = "mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 focus:border-indigo-500 focus:outline-2 focus:outline-offset-2 focus:outline-indigo-500";

export default function PracticeHome() {
  const { t } = useI18n();
  const router = useRouter();
  const [starting, startNavigation] = useTransition();
  const preferences = useUserPreferences();
  const { level, year, type, mode } = preferences.data.home;
  const examTiming = preferences.data.home.examTiming ?? "timed";
  const source = preferences.data.home.source === "imported" && importedBankSummary.available === 0 ? "original" : preferences.data.home.source;
  const selection = questionTypes.find((item) => item.value === type) ?? questionTypes[0];
  const bankLevels = getBankLevels(source);
  const activeLevel = bankLevels.includes(level) ? level : bankLevels[0] ?? "N2";
  const periods = getBankPeriods(source, activeLevel);
  const activePeriod = year === RANDOM_PERIOD || periods.includes(year) ? year : periods[0] ?? "2026";
  const random = activePeriod === RANDOM_PERIOD;
  const counts = getBankCount(source, activeLevel, activePeriod, type);
  const questionCount = random ? Math.min(RANDOM_QUESTION_TARGET, counts.available) : counts.available;
  const { data, ready, error } = useStudyHistory();
  const trails = useMemo(() => questionTrails(data), [data]);
  const paperId = `${source === "imported" ? "imported-" : ""}${activeLevel}-${activePeriod}-${type}`;
  const selectedAttempts = data.attempts.filter(a => a.mode === mode && (mode !== "exam" || (a.examTiming ?? "timed") === examTiming)
    && (random ? a.source === source && a.level === activeLevel && a.type === type && isRandomPeriod(a.year) : a.paperId === paperId));
  const resumable = [...selectedAttempts].filter(a => a.status !== "completed").sort((a, b) => b.updatedAt - a.updatedAt)[0];
  let examDuration: number | undefined;
  if (mode === "exam" && examTiming === "timed" && questionCount > 0) {
    if (resumable?.status === "active" && !resumable.examStage) {
      examDuration = resumable.examDurationSeconds ?? getLegacyExamDuration(resumable.questions.length);
    } else if (!random) {
      const sectionCounts: ExamQuestionCounts = {};
      for (const item of questionTypes) {
        if (item.category && (type === "all" || item.value === type)) {
          sectionCounts[item.category] = getBankCount(source, activeLevel, activePeriod, item.value).available;
        }
      }
      examDuration = getExamDuration(activeLevel, sectionCounts, source === "original");
    }
  }
  const recent = [...data.attempts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const completed = selectedAttempts.filter(a => a.status === "completed");
  const best = completed.map(studyScore).filter(score => !score.pendingAnswers).sort((a, b) => b.score / b.maxScore - a.score / a.maxScore)[0];
  const done = [...trails].filter(([id, q]) => {
    const samePaper = random ? q.level === activeLevel && (source === "imported" ? id.startsWith("imported:") : !id.startsWith("imported:")) : source === "imported" ? id.startsWith(`imported:${activePeriod}:${activeLevel}:`) : id.startsWith(`${activeLevel}-${activePeriod}-`);
    return samePaper && (selection.category === null || q.category === selection.category);
  }).length;
  const newParams = new URLSearchParams({ source, level: activeLevel, year: activePeriod, type, mode, fresh: "1" });
  if (mode === "exam") newParams.set("timing", examTiming);
  const newUrl = `/practice?${newParams}`;

  function beginPractice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (starting || !ready || !preferences.ready || questionCount === 0) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) params.set(key, String(value));
    if (resumable) params.set("year", resumable.year);
    else if (random) params.set("year", createRandomPeriod());
    startNavigation(() => router.push(`/practice?${params}`));
  }

  function restartRandom(event: MouseEvent<HTMLAnchorElement>) {
    if (!random || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (starting) return;
    const url = new URL(event.currentTarget.href);
    url.searchParams.set("year", createRandomPeriod());
    startNavigation(() => router.push(`${url.pathname}${url.search}`));
  }

  return (
    <main className="flex-1 bg-slate-50 px-4 py-5 font-sans text-slate-900 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 pb-1">
          <p className="text-sm font-bold tracking-widest text-indigo-600">JLPT Practice</p>
          <nav aria-label={t("个人学习")} className="flex items-center gap-2"><Link href="/history" aria-label={t("学习记录")} title={t("学习记录")} className={actionButtonClass}><ActionLabel icon="history">{t("学习记录")}</ActionLabel></Link><Link href="/favorites" aria-label={t("我的收藏")} title={t("我的收藏")} className={actionButtonClass}><ActionLabel icon="favorites">{t("我的收藏")}</ActionLabel></Link><DisplaySettings /></nav>
        </header>
        {error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t(error)}</p>}
        {preferences.error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t(preferences.error)}</p>}
        <LearningNextCard data={data} ready={ready} />
        <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_1fr]">
        <section aria-labelledby="selection-title" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="selection-title" className="text-xl font-bold">{t("选择练习")}</h2>
          <form action="/practice" method="get" onSubmit={beginPractice} className="mt-4">
            <input type="hidden" name={resumable ? "attempt" : "fresh"} value={resumable?.id ?? "1"} />
            <label className="mb-4 block text-sm font-semibold">{t("题库来源")}<select name="source" value={source} onChange={(event) => { const next = bankSources.find((item) => item.value === event.target.value); if (next) setUserPreferences("home", { source: next.value }); }} className={selectClassName}>
                {bankSources.map((item) => <option key={item.value} value={item.value} disabled={item.value === "imported" && importedBankSummary.available === 0}>{t(item.label)}</option>)}
              </select>
            </label>
            <fieldset className="mb-4">
              <legend className="mb-3 text-sm font-semibold">{t("作答模式")}</legend>
              <div className="grid grid-cols-2 gap-2">
                {practiceModes.map((item) => <label key={item.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2 ${mode === item.value ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-300"}`}>
                  <input type="radio" name="mode" value={item.value} checked={mode === item.value} onChange={() => setUserPreferences("home", { mode: item.value })} className="mt-1 h-4 w-4 shrink-0 accent-indigo-600" />
                  <span><span className="block font-semibold">{t(item.label)}</span><span className="mt-1 hidden text-sm leading-6 sm:block text-slate-600">{t(item.description)}</span></span>
                </label>)}
              </div>
            </fieldset>
            {mode === "exam" && <fieldset className="mb-4">
              <legend className="text-sm font-semibold">{t("计时方式")}</legend>
              <div className="flex flex-wrap gap-x-6">
                {examTimings.map(item => <label key={item.value} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input type="radio" name="timing" value={item.value} checked={examTiming === item.value} onChange={() => setUserPreferences("home", { examTiming: item.value })} className="h-4 w-4 accent-indigo-600" />
                  {t(item.label)}
                </label>)}
              </div>
            </fieldset>}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                {t("日语等级")}<select name="level" value={activeLevel} onChange={(event) => { const next = bankLevels.find((level) => level === event.target.value); if (next) setUserPreferences("home", { level: next }); }} className={selectClassName}>
                  {bankLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">
                {t("场次／版本")}<select name="year" value={activePeriod} onChange={(event) => { const period = event.target.value; setUserPreferences("home", { year: period, type: period === RANDOM_PERIOD && type === "all" ? "vocabulary" : type }); }} className={selectClassName}>
                  <option value={RANDOM_PERIOD}>{t("全部题库随机")}</option>
                  {periods.map((period) => <option key={period} value={period}>{t(formatPeriod(period))}</option>)}
                </select>
              </label>
              <label className="col-span-2 text-sm font-semibold sm:col-span-1">
                {t("题目类型")}<select name="type" value={type} onChange={(event) => { const next = questionTypes.find((type) => type.value === event.target.value); if (next) setUserPreferences("home", { type: next.value }); }} className={selectClassName}>
                  {questionTypes.filter((item) => !random || item.value !== "all").map((item) => {
                    const count = getBankCount(source, activeLevel, activePeriod, item.value);
                    const plannedCount = Math.min(RANDOM_QUESTION_TARGET, count.available);
                    const approximate = random && count.available > RANDOM_QUESTION_TARGET && item.value !== "vocabulary";
                    return <option key={item.value} value={item.value} disabled={count.available === 0}>{t(item.label)} · {random ? approximate ? t("约 {0} 题", { 0: plannedCount }) : `${plannedCount} ${t("题")}` : <>{count.available} {t("题")}{t(count.excluded > 0 ? `（${count.excluded} 题暂不可用）` : "")}</>}</option>;
                  })}
                </select>
              </label>
            </div>
            {random && <p className="mt-3 text-xs leading-6 text-slate-500">{t("从当前等级、单项的全部场次按子题型均衡抽取约 20 题。题组完整保留，题量不足时使用全部题目。")}</p>}
            {source === "original" && type === "all" && <p className="mt-3 text-xs leading-6 text-amber-800">{t("原创卷尚无听力题，整卷估分会标记为不完整。完整整卷请选用户提供题库。")}</p>}
            {examDuration !== undefined && <p className="mt-3 text-xs leading-6 text-slate-500">{t("训练时长：{0} 分钟", { 0: examDuration / 60 })}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <PracticeStartButton pending={starting} disabled={!ready || !preferences.ready || questionCount === 0} label={resumable ? "继续上次" : mode === "exam" ? "进入考试准备" : "开始练习"} />
              {resumable && <Link href={newUrl} onClick={restartRandom} prefetch={random ? false : undefined} className="inline-flex min-h-12 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-slate-50 hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">{t("重新开始")}</Link>}
            </div>
          </form>
          <section aria-label={t("本卷历史足迹")} aria-live="polite" aria-atomic="true" className="mt-5 rounded-xl bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm"><h3 className="font-semibold text-slate-700">{t("本卷历史足迹")}</h3><p className="tabular-nums text-slate-600">{random ? t("累计已练 {0} 题", { 0: ready ? Math.min(done, counts.available) : "—" }) : t("累计已练 {0}/{1} 题", { 0: ready ? Math.min(done, counts.available) : "—", 1: counts.available })}</p></div>
            {!random && <progress aria-label={t("本卷已练题目")} value={Math.min(done, counts.available)} max={counts.available || 1} className="mt-3 block h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-indigo-500 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:bg-indigo-500" />}
            <div className="mt-3 space-y-1 text-xs leading-5 text-slate-500"><p className="text-[clamp(10px,2.9vw,12px)]">{t("累计完成题目，重复只计一次，非上次进度。")}</p>{best && <p>{t("已完成 {0} 次 · 最佳 {1}/{2}", { 0: completed.length, 1: best.score, 2: best.maxScore })}</p>}</div>
          </section>
        </section>

        <aside className="space-y-5">
          <section className={studyCard} aria-labelledby="recent-title"><div className="mb-4 flex items-center justify-between"><h2 id="recent-title" className="font-bold">{t("最近作答")}</h2><Link href="/history" className="text-xs font-semibold text-indigo-600">{t("全部记录 →")}</Link></div>{!ready ? <LoadingSkeleton label="正在读取学习记录……" /> : recent.length ? <div className="space-y-2">{recent.map(a => <AttemptCard key={a.id} attempt={a} />)}</div> : <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center"><p className="text-sm text-slate-500">{t("从第一道题开始，积累你的学习足迹。")}</p><p className="mt-2 text-xs text-slate-400">{t("进度与每次交卷成绩自动保存")}</p></div>}</section>
        </aside>
        </div>
        <details className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500"><summary className="cursor-pointer font-semibold text-slate-700">{t("题库说明与记录帮助")}</summary><div className="mt-3 space-y-2 text-xs leading-6"><p>{t("进度、历史成绩与做题足迹自动保存在当前浏览器，可在学习记录中登录账号备份到云端，在其他设备导入。学习天数按日本时间计算。")}</p><p>{t("题号右上角的小圆点表示曾练习；当前作答仍用颜色显示正误。整篇阅读与长文语法题统一提交后才留下足迹。")}</p><p>{t("用户题库已导入")}{importedBankSummary.files} {t("个文件、")}{importedBankSummary.available} {t("道可作答题；资源不完整的")}{importedBankSummary.unavailable} {t("道题暂不参与作答。原创题库不代表官方真题。题量、时长及成绩不等同于正式 JLPT 评分。")}</p></div></details>
        <footer className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 py-3 text-xs text-slate-500">
          <span>{t("更多工具")}</span>
          <span aria-hidden="true">·</span>
          <Link href="/frequency" target="_blank" rel="noopener noreferrer" prefetch={false} className="inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline">{t("题库词频统计")} <span aria-hidden="true">↗</span></Link>
          <a href="https://dotknow.vercel.app/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline">点解 <span aria-hidden="true">↗</span></a>
          <a href="https://shijian-video.vercel.app/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline">视笺 <span aria-hidden="true">↗</span></a>
          <a href="https://tekaku-website.vercel.app/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline">手书 <span aria-hidden="true">↗</span></a>
          <a href="https://tabelog-silk.vercel.app/menu" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline">tabeLog <span aria-hidden="true">↗</span></a>
        </footer>
      </div>
    </main>
  );
}
