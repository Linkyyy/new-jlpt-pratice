"use client";

import FloatingSettings from "@/components/floating-settings";
import DictionaryLookupSetting from "@/components/dictionary-lookup-setting";
import ListeningLayoutSetting from "@/components/listening-layout-setting";
import PassagePenSetting from "@/components/passage-pen-setting";
import ResponsivePanel from "@/components/responsive-panel";
import SettingSwitch from "@/components/setting-switch";
import { listeningSource } from "@/data/listening-subtitles";
import type { PracticeMode } from "@/data/practice-modes";
import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import { useI18n } from "@/lib/i18n";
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
  const preferences = useUserPreferences();
  const { instantFeedback, swipeEnabled, buttonsEnabled, keyboardEnabled } = preferences.data.practice;
  const practicing = mode === "practice" && !reviewing;
  const question = paper.questions[questionIndex];
  const settingsTitle = t(reviewing ? "复习设置" : mode === "exam" ? "考试设置" : "练习设置");
  const excludedCount = paper.excludedCount ?? 0;
  const excludedMessage = mode === "exam" ? "{0} 题因资源缺失未计入本次考试。" : " {0} 题因资源缺失未计入本次练习。";

  return <ResponsivePanel title={t("答题卡")} className="answer-card-panel" trigger={trigger} overviewLabel={t("答题卡一览")} headerAction={
    <FloatingSettings title={settingsTitle}>
      <fieldset>
        <legend className="sr-only">{t("答题与显示")}</legend>
        <div className="grid gap-3">
          {practicing && <SettingSwitch label={t("点击选项即显示答案")} name="instant-feedback" checked={instantFeedback}
            onChange={value => setUserPreferences("practice", { instantFeedback: value })} />}
          <FontSizeSetting value={fontSize} onChange={onFontSizeChange} />
          <PassagePenSetting />
          <DictionaryLookupSetting />
          {question && listeningSource(question) && <ListeningLayoutSetting />}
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
    <QuestionOverview paper={paper} currentIndex={questionIndex} questionRange={questionRange} onSelect={onSelect} getStatus={getStatus} />
  </ResponsivePanel>;
}
