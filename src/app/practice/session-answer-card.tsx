"use client";

import FloatingSettings from "@/components/floating-settings";
import DictionaryLookupSetting from "@/components/dictionary-lookup-setting";
import PassagePenSetting from "@/components/passage-pen-setting";
import ResponsivePanel from "@/components/responsive-panel";
import SettingSwitch from "@/components/setting-switch";
import type { PracticeMode } from "@/data/practice-modes";
import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import { useI18n } from "@/lib/i18n";
import { Icon } from "../v1.1/icons";
import { useV11 } from "@/components/v11-link";
import { translatePeriod } from "@/lib/i18n/translate";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import FontSizeSetting from "./font-size-setting";
import NavigationSettings from "./navigation-settings";
import QuestionOverview, { type QuestionStatus } from "./question-overview";

interface SessionAnswerCardProps {
  paper: PracticePaper;
  mode: PracticeMode;
  reviewing: boolean;
  trigger: string;
  questionIndex: number;
  questionRange?: readonly [first: number, end: number];
  getStatus: (question: PracticeQuestion) => QuestionStatus;
  onSelect: (index: number) => void;
  fontSize: number;
  onFontSizeChange: (value: number) => void;
}

export default function SessionAnswerCard({ paper, mode, reviewing, trigger, questionIndex, questionRange, getStatus, onSelect, fontSize, onFontSizeChange }: SessionAnswerCardProps) {
  const { t } = useI18n();
  const modern = useV11();
  const preferences = useUserPreferences();
  const { instantFeedback, swipeEnabled, buttonsEnabled, keyboardEnabled } = preferences.data.practice;
  const practicing = mode === "practice" && !reviewing;
  const settingsTitle = t(reviewing ? "复习设置" : mode === "exam" ? "考试设置" : "练习设置");
  const excludedCount = paper.excludedCount ?? 0;
  const excludedMessage = mode === "exam" ? "{0} 题因资源缺失未计入本次考试。" : " {0} 题因资源缺失未计入本次练习。";

  // Only include the current exam stage. While an exam is in progress getStatus
  // deliberately reports selected answers without grading them.
  const [first, end] = questionRange ?? [0, paper.questions.length];
  const total = end - first;
  const byStatus: Record<QuestionStatus, number[]> = { empty: [], draft: [], incorrect: [], correct: [], answered: [] };
  if (modern) {
    for (let i = first; i < end; i++) byStatus[getStatus(paper.questions[i])].push(i);
  }
  const count = total - byStatus.empty.length - byStatus.draft.length;
  const labels = { empty: "未答", draft: "待提交", incorrect: "答错", correct: "答对", answered: "已作答" };
  const percent = total ? Math.floor(count * 100 / total) : 0;
  function jump(index: number, control: HTMLElement) {
    if (!Number.isInteger(index) || index < first || index >= end) return;
    onSelect(index);
    control.closest<HTMLDialogElement>("dialog:modal")?.close();
  }
  const mobileTrigger = <span className="jl-sheet-trigger">
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8">
      <rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/>
      <rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>
    </svg>
    <span aria-hidden="true" className="jl-sheet-title">{t("答题卡")}</span>
    <span aria-hidden="true" className="jl-sheet-amount">{count} / {total}</span>
    <span className="sr-only">{trigger}</span>
  </span>;

  return <ResponsivePanel title={t("答题卡")} className="answer-card-panel" overviewIndex={modern ? questionIndex : undefined} trigger={modern ? mobileTrigger : trigger} overviewLabel={t("答题卡一览")} headerAction={
    <FloatingSettings title={settingsTitle}>
      <fieldset>
        <legend className="sr-only">{t("答题与显示")}</legend>
        <div className="grid gap-3">
          {practicing && <SettingSwitch label={t("点击选项即显示答案")} name="instant-feedback" checked={instantFeedback}
            onChange={value => setUserPreferences("practice", { instantFeedback: value })} />}
          <FontSizeSetting value={fontSize} onChange={onFontSizeChange} />
          <PassagePenSetting />
          <DictionaryLookupSetting />
        </div>
        {practicing && <p className="mt-3 text-xs leading-6 text-slate-500">{t("文章题完成全部小题后统一提交，即时判定仅用于独立题。已提交答案保持锁定。")}</p>}
      </fieldset>
      <NavigationSettings swipeEnabled={swipeEnabled} buttonsEnabled={buttonsEnabled} keyboardEnabled={keyboardEnabled}
        onSwipeChange={value => setUserPreferences("practice", { swipeEnabled: value })}
        onButtonsChange={value => setUserPreferences("practice", { buttonsEnabled: value })}
        onKeyboardChange={value => setUserPreferences("practice", { keyboardEnabled: value })} />
      {preferences.error && <p role="alert" className="mt-2 text-xs text-amber-800">{t(preferences.error)}</p>}
      {(!practicing || excludedCount > 0) && <p className="mt-4 text-xs leading-6 text-slate-500">
        {!practicing && <>{t(paper.sourceLabel)} · {translatePeriod(paper.periodLabel ?? paper.year, paper.source, t)}。</>}
        {excludedCount > 0 && <> {t(excludedMessage, { 0: excludedCount })}</>}
      </p>}
      {practicing && <p className="mt-4 hidden text-xs leading-6 text-slate-500 lg:block">{t("进度自动保存在当前浏览器，可从首页继续练习。")}</p>}
    </FloatingSettings>
  }>
    {modern && <div data-overview-summary className="jl-sheet-summary">
      <div className="jl-sheet-progress">
        <div role="progressbar" className="jl-sheet-ring" aria-label={t("作答进度")} aria-valuemin={0} aria-valuenow={count} aria-valuemax={total}>
          <svg aria-hidden="true" viewBox="0 0 52 52" fill="none" strokeWidth="4.5">
            <circle cx="26" cy="26" r="22.5" stroke="var(--accent-soft)" />
            {count > 0 && <circle cx="26" cy="26" r="22.5" stroke="currentColor" pathLength={total} strokeDasharray={`${count} ${total}`} strokeLinecap="round" />}
          </svg>
          {count > 0 && percent === 0 ? "<1" : percent}%
        </div>
        <div className="jl-sheet-count">
          <span>{t("作答进度")}</span>
          <strong>{count} <small>/ {total}</small></strong>
        </div>
        {total > 20 && <form className="jl-sheet-seek" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const field = form.querySelector("input")!;
          field.blur();
          jump(field.valueAsNumber - 1, form);
          field.value = "";
        }}>
          <input type="number" inputMode="numeric" enterKeyHint="go" aria-label={t("题号")}
            placeholder={t("题号…")} min={first + 1} max={end} required autoComplete="off" />
          <button aria-label={t("跳转")} title={t("跳转")} type="submit"><Icon name="arrow" size={17} /></button>
        </form>}
      </div>
      <div className="jl-sheet-jumps">
        {(Object.keys(byStatus) as QuestionStatus[]).map(status => {
          const indices = byStatus[status];
          if (!indices.length) return null;
          const target = indices.find(index => index > questionIndex) ?? indices[0];
          const jumpTo = t("跳转至第 {0} 题", { 0: target + 1 });
          return <button type="button" key={status} className={`question-${status}`}
            title={jumpTo} aria-label={`${t(labels[status])} ${indices.length} · ${jumpTo}`}
            onClick={event => jump(target, event.currentTarget)}>
            <i aria-hidden="true">{status !== "empty" && <Icon size={11} name={status === "draft" ? "time" : status === "incorrect" ? "close" : "check"} />}</i>
            {t(labels[status])} <b>{indices.length}</b>
            <Icon name="next" size={13} />
          </button>;
        })}
      </div>
    </div>}
    <QuestionOverview paper={paper} currentIndex={questionIndex} questionRange={questionRange} onSelect={onSelect} getStatus={getStatus} />
  </ResponsivePanel>;
}
