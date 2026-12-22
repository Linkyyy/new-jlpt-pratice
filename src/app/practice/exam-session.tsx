"use client";

import { useI18n } from "@/lib/i18n";
import { translatePeriod } from "@/lib/i18n/translate";

import SessionTopline, { QuestionHeading } from "./session-topline";
import type { QuestionStatus } from "./question-overview";
import SessionAnswerCard from "./session-answer-card";
import PenProvider from "@/components/pen-provider";
import { useStudyRouter, useV11 } from "@/components/v11-link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { OptionId, PracticeQuestion } from "@/data/practice-question";
import type { PracticePaper } from "@/data/practice-papers";
import { EXAM_BREAK_SECONDS, formatDuration, getExamDuration, getLegacyExamDuration, type ExamQuestionCounts } from "@/data/practice-modes";
import PracticeConfirmDialog, { type ConfirmationAction } from "./practice-confirm-dialog";
import QuestionAnswer from "./question-answer";
import ReadingWorkspace from "./reading-workspace";
import { usesArticleDrawer } from "./article-questions";
import ReviewToolbar from "./review-toolbar";
import { useQuestionSwipe } from "./use-question-swipe";
import { useQuestionKeyboard } from "./use-question-keyboard";
import { useResultView } from "../(study)/result-report";
import SessionResults, { type SelectedAnswers } from "./session-results";
import { useExamTimer } from "./use-exam-timer";
import QuestionActions from "@/components/question-actions";
import QuestionBody from "@/components/question-body";
import type { ExamStage, StudyAttempt } from "@/lib/study-store";
import { useStudyPersistence } from "./use-study-persistence";
import { useQuestionFontSize } from "./use-question-font-size";
import { useQuestionInstructions } from "./use-question-instructions";
import { isRandomPeriod, questionPeriod } from "@/data/random-practice";
import { formatPeriod } from "@/data/bank-catalog";
import { useUserPreferences } from "@/lib/user-preferences";

type ExamPhase = "ready" | "running" | "break" | "finished";

const examPanel = "session-content exam-ready lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8";
const primaryButton = "min-h-12 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600";
const secondaryButton = "min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40";

export default function ExamSession({ paper, attempt, initialSaveError, initialQuestionIndex = 0, initialReview = false, onRestart }: { paper: PracticePaper; attempt: StudyAttempt; initialSaveError: string | null; initialQuestionIndex?: number; initialReview?: boolean; onRestart: () => void }) {
  const { t } = useI18n();
  const router = useStudyRouter();
  const modern = useV11();
  const listeningStart = paper.questions.findIndex(question => question.category === "听力");
  const [status, setStatus] = useState(attempt.status);
  const [examStage, setExamStage] = useState<ExamStage | undefined>(() => {
    // Active attempts created before section timing keep their saved clock.
    if (attempt.examStage || attempt.status !== "ready") return attempt.examStage;
    if (attempt.type === "all" && listeningStart > 0 && paper.questions.slice(listeningStart).every(question => question.category === "听力")) return "written";
  });
  const phase: ExamPhase = status === "ready" ? "ready" : status === "completed" ? "finished" : examStage === "break" ? "break" : "running";
  const [questionIndex, setQuestionIndex] = useState(() => {
    if (!examStage || attempt.status === "completed") return initialQuestionIndex;
    if (examStage === "written") return initialQuestionIndex < listeningStart ? initialQuestionIndex : 0;
    return Math.max(listeningStart, initialQuestionIndex);
  });
  const [answers, setAnswers] = useState<SelectedAnswers>(() => Object.fromEntries(Object.entries(attempt.answers).filter(([, a]) => a).map(([id, a]) => [id, a!.selectedOptionId])));
  const resultView = useResultView();
  const [showResults, setShowResults] = useState(attempt.status === "completed" && !initialReview);
  const [timedOut, setTimedOut] = useState(attempt.timedOut);
  const [elapsedSeconds, setElapsedSeconds] = useState(attempt.elapsedSeconds);
  const preferences = useUserPreferences();
  const { swipeEnabled, buttonsEnabled, keyboardEnabled } = preferences.data.practice;
  const [confirmationAction, setConfirmationAction] = useState<ConfirmationAction | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageSubmitted = useRef(attempt.status === "completed");
  const previousView = useRef({ phase, questionIndex, showResults });
  const random = isRandomPeriod(paper.year);
  const scaleToQuestionCount = random || paper.source !== "imported";
  const durations = useMemo(() => {
    const counts: ExamQuestionCounts = {};
    for (const { category } of paper.questions) counts[category] = (counts[category] ?? 0) + 1;
    const level = paper.questions[0].level;
    const { 听力: listening, ...written } = counts;
    return {
      total: getExamDuration(level, counts, scaleToQuestionCount),
      written: getExamDuration(level, written, scaleToQuestionCount),
      listening: getExamDuration(level, { 听力: listening }, scaleToQuestionCount),
    };
  }, [paper, scaleToQuestionCount]);
  const [durationSeconds, setDurationSeconds] = useState(() => {
    if (attempt.examTiming === "untimed") return null;
    if (attempt.examDurationSeconds !== undefined) return attempt.examDurationSeconds;
    if (examStage === "listening") return durations.listening;
    if (examStage) return durations.written;
    return attempt.status === "active" ? getLegacyExamDuration(attempt.questions.length) : durations.total;
  });
  const timed = durationSeconds !== null;
  const timer = useExamTimer(phase === "break" ? EXAM_BREAK_SECONDS : durationSeconds, checkDeadline, attempt.deadline, attempt.examStartedAt);
  const question = paper.questions[questionIndex];
  const sourcePeriod = random ? questionPeriod(question) : undefined;
  const article = usesArticleDrawer(question, paper.questions);
  const written = article && question.category !== "听力";
  const { mobile, fontSize, setFontSize, savedFontSizes } = useQuestionFontSize(attempt, written);
  const instructions = useQuestionInstructions(paper, question, mobile);
  const [articleTools, setArticleTools] = useState<HTMLDivElement | null>(null);
  const selectedOptionId = answers[question.id] ?? null;
  const finished = phase === "finished";
  const firstIndex = !finished && examStage === "listening" ? listeningStart : 0;
  const endIndex = !finished && examStage === "written" ? listeningStart : paper.questions.length;
  const activeQuestions = paper.questions.slice(firstIndex, endIndex);
  const answeredCount = activeQuestions.filter(item => answers[item.id] !== undefined).length;
  const unansweredCount = activeQuestions.length - answeredCount;
  const nextUnanswered = activeQuestions.findIndex((item, index) => index + firstIndex !== questionIndex && answers[item.id] === undefined);
  const lastQuestion = questionIndex === endIndex - 1;
  const submitAction = examStage === "written" ? "submit-written" : "submit";
  const submitLabel = examStage === "written" ? "提交笔试" : "交卷";
  const savedAnswers = useMemo(() => Object.fromEntries(Object.entries(answers).filter(([, id]) => id).map(([id, selectedOptionId]) => [id, { selectedOptionId: selectedOptionId!, submitted: finished }])), [answers, finished]);
  const saveError = useStudyPersistence(attempt, paper, question.id, {
    answers: savedAnswers,
    status,
    examStage: status === "ready" ? undefined : examStage,
    deadline: status === "active" ? timer.deadline : null,
    examDurationSeconds: phase === "ready" ? undefined : durationSeconds ?? undefined,
    examStartedAt: timer.startedAt,
    elapsedSeconds,
    timedOut,
    ...savedFontSizes,
  }, initialSaveError);

  useEffect(() => {
    const previous = previousView.current;
    previousView.current = { phase, questionIndex, showResults };
    if (previous.phase === phase && previous.questionIndex === questionIndex && previous.showResults === showResults) return;
    if (!headingRef.current?.closest("[hidden]")) headingRef.current?.focus({ preventScroll: true });
    if (phase === "break" || showResults || !article) headingRef.current?.scrollIntoView({ block: "start" });
  }, [phase, questionIndex, showResults, article]);

  useEffect(() => {
    if (status !== "active" || !saveError) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [status, saveError]);

  function startExam() {
    timer.start();
    setStatus("active");
  }

  function startListening() {
    if (phase !== "break") return;
    const limit = timed ? durations.listening : null;
    stageSubmitted.current = false;
    timer.start(limit);
    setDurationSeconds(limit);
    setExamStage("listening");
    setQuestionIndex(listeningStart);
  }

  function finishStage(expired: boolean) {
    if (phase !== "running" || stageSubmitted.current) return;
    stageSubmitted.current = true;
    const submittedAt = expired ? timer.deadline ?? Date.now() : Date.now();
    const elapsed = timer.stop();
    setElapsedSeconds(total => total + elapsed);
    dialogRef.current?.close();
    if (examStage === "written") {
      timer.start(EXAM_BREAK_SECONDS, submittedAt);
      setExamStage("break");
      setQuestionIndex(listeningStart);
      return;
    }
    setTimedOut(expired);
    setStatus("completed");
    setShowResults(true);
  }

  function checkDeadline(): boolean {
    if (phase !== "running") return false;
    if (timer.deadline !== null && Date.now() >= timer.deadline) {
      finishStage(true);
      return true;
    }
    return false;
  }

  function selectOption(optionId: OptionId) {
    if (phase !== "running" || stageSubmitted.current || checkDeadline()) return;
    setAnswers((previous) => ({ ...previous, [question.id]: optionId }));
  }

  function questionStatus(item: PracticeQuestion): QuestionStatus {
    const selected = answers[item.id];
    if (selected === undefined) return "empty";
    if (!finished || item.correctOptionId === null) return "answered";
    return selected === item.correctOptionId ? "correct" : "incorrect";
  }

  function goToQuestion(index: number) {
    if ((phase !== "running" && !finished) || index < firstIndex || index >= endIndex || checkDeadline()) return;
    setQuestionIndex(index);
    setShowResults(false);
  }

  function requestConfirmation(action: ConfirmationAction) {
    if (checkDeadline()) return;
    setConfirmationAction(action);
    dialogRef.current?.showModal();
  }

  function handleHomeClick(event: MouseEvent<HTMLAnchorElement>) {
    if (status !== "active" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    requestConfirmation("leave");
  }

  function confirmAction() {
    if (checkDeadline()) return;
    dialogRef.current?.close();
    if (confirmationAction === "submit" || confirmationAction === "submit-written") finishStage(false);
    if (confirmationAction === "leave") router.push("/");
    if (confirmationAction === "restart") {
      onRestart();
    }
  }

  useQuestionKeyboard({
    enabled: keyboardEnabled && (phase === "running" || finished) && !showResults,
    anchorRef: headingRef,
    onSelect: (index) => { const option = question.options[index]; if (option) selectOption(option.id); },
    onAdvance: () => {
      if (finished && lastQuestion) setShowResults(true);
      else if (!lastQuestion) goToQuestion(questionIndex + 1);
      else requestConfirmation(submitAction);
    },
    onNavigate: (direction) => goToQuestion(questionIndex + direction),
  });

  const swipe = useQuestionSwipe((direction) => goToQuestion(questionIndex + direction), swipeEnabled);

  // On phones the actions share the answer sheet row, outside both scrolling panes.
  const docked = modern && mobile;
  const actions = (
    <div className="answer-actions mt-5">
      {buttonsEnabled && <button type="button" onClick={() => goToQuestion(questionIndex - 1)} disabled={questionIndex === firstIndex} className={`${secondaryButton} jl-previous`}>{t("← 上一题")}</button>}
      {!lastQuestion ? buttonsEnabled && <button type="button" onClick={() => goToQuestion(questionIndex + 1)} className={`${primaryButton} flex-1`}>{t("下一题 →")}</button> : finished ? <button data-feature="result.summary" type="button" onClick={() => setShowResults(true)} className={`${primaryButton} flex-1`}>{t("返回结算")}</button> : <button data-feature="exam.submit" type="button" onClick={() => requestConfirmation(submitAction)} className={`${primaryButton} flex-1`}>{t(submitLabel)}</button>}
    </div>
  );

  const results = showResults && <SessionResults paper={paper} view={resultView} saveError={saveError}
    answers={answers} headingRef={headingRef} onReview={goToQuestion} onRestart={() => requestConfirmation("restart")} exam={{ elapsedSeconds, timedOut }} />;
  const confirmation = <PracticeConfirmDialog dialogRef={dialogRef} action={confirmationAction} onConfirm={confirmAction} onClose={() => setConfirmationAction(null)} sessionLabel="考试" countdownContinues={timed && phase === "running"} unansweredCount={unansweredCount} progressSaved={!saveError} />;

  if (modern && results) return <>{results}{confirmation}</>;

  return (
    <main className="session-page min-h-screen bg-slate-50 px-4 py-4 font-sans text-slate-900 sm:px-8 sm:py-6">
      <div className="session-layout" style={{ "--practice-font-size": `${fontSize}px` } as CSSProperties}>
        <PenProvider questionId={question.id}>
        <header className="session-header mb-6">
          {saveError && <p role="alert" className="session-save-error mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t(saveError)} {t("当前作答尚未保存，请勿关闭页面。")}</p>}
          <SessionTopline paper={paper} level={question.level} onHomeClick={handleHomeClick}
            articleToolsRef={mobile && written && !showResults && (phase === "running" || finished) ? setArticleTools : undefined} />
          <p className="mb-4 text-sm text-slate-500">{t(paper.sourceLabel ?? "原创模拟题库")} · {t(finished ? "复习模式" : "考试模式")} · {t(paper.typeLabel)}</p>
          {Boolean(paper.excludedCount) && <p className="hidden lg:block mb-4 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">{paper.excludedCount} {t("题因配套资源缺失或数据不完整未计入当前试卷，本次只评估可作答题目。")}</p>}

        </header>

        {finished && !showResults && <ReviewToolbar onReturn={() => setShowResults(true)} />}
        {phase === "running" && <div className="session-timer sticky top-0 z-10 mb-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
          <p className={`text-sm font-semibold ${timed && timer.remainingSeconds <= 60 ? "text-rose-700" : "text-slate-700"}`}>
            {examStage && `${t(examStage === "written" ? "笔试" : "听力")} · `}<span>{t(timed ? "剩余时间" : "不限时")}</span>
            {timed && <span role="timer" aria-live="off" data-remaining-seconds={timer.remainingSeconds} className="ml-1 font-mono text-lg tabular-nums">{formatDuration(timer.remainingSeconds)}</span>}
          </p>
          <button data-feature="exam.submit" type="button" onClick={() => requestConfirmation(submitAction)} className={primaryButton}>{t(submitLabel)}</button>
        </div>}

        {(phase === "running" || finished) && <SessionAnswerCard paper={paper} mode="exam" reviewing={finished}
          trigger={t(`答题卡 · 已作答 ${answeredCount}/${activeQuestions.length}`)} questionIndex={questionIndex} questionRange={[firstIndex, endIndex]}
          getStatus={questionStatus} onSelect={goToQuestion} fontSize={fontSize} onFontSizeChange={setFontSize} />}

        {phase === "ready" ? (
          <section className={examPanel} aria-labelledby="exam-ready-title">
            <h1 ref={headingRef} tabIndex={-1} id="exam-ready-title" className="scroll-mt-6 text-2xl font-bold outline-none">{t("准备开始考试")}</h1>
            <p className="mt-4 text-slate-600">{t(paper.level)} · {translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t)} · {t(paper.typeLabel)} {t("· 共")}{paper.questions.length} {t("题")}</p>
            <p className="mt-3 text-lg font-semibold text-indigo-700">{timed ? examStage
              ? t("笔试 {0} 分钟 · 听力 {1} 分钟", { 0: durationSeconds / 60, 1: durations.listening / 60 })
              : t("训练时长：{0} 分钟", { 0: durationSeconds / 60 }) : t("不限时")}</p>
            <ul className="mt-5 list-disc space-y-3 pl-5 text-sm leading-7 text-slate-600">
              <li>{t(examStage ? "本阶段可切题并修改答案，完成笔试和听力后统一显示解析。" : "选项自动保存在当前浏览器，可自由切题并修改，交卷前不显示答案和解析。")}</li>
              {timed && <li>{t(examStage ? "笔试和听力分别倒计时，每部分到点自动提交。" : "点击“开始考试”开始倒计时，时间到后自动交卷。切题、打开弹窗或切到后台时，倒计时继续。")}</li>}
              {examStage && <li>{t("提交笔试后休息 {0} 分钟，可随时开始听力。", { 0: EXAM_BREAK_SECONDS / 60 })}</li>}
              <li>{t("手动交卷需要确认。未作答题目不计分，交卷后答案锁定。")}</li>
              <li>{t(timed ? "刷新或离开后可从首页续考，考试仍按原截止时间计时；到期恢复时自动交卷。" : "刷新或离开后可从首页续考。")}</li>
            </ul>
            <p className="mt-5 text-xs leading-6 text-slate-500">{t(paper.source === "imported" ? "本卷来自用户提供题库；未接入的媒体题不计入本次作答。" : "这是原创精简文字卷，不含听力。")} {timed && t(scaleToQuestionCount ? "时长按题型和本卷题量折算。" : "时长参照 JLPT 整卷时间分配。")}</p>
            <button data-feature="exam.start" type="button" onClick={startExam} className={`${primaryButton} mt-6 w-full sm:w-auto`}>{t("开始考试")}</button>
          </section>
        ) : phase === "break" ? (
          <section className={examPanel} aria-labelledby="exam-break-title">
            <h1 ref={headingRef} tabIndex={-1} id="exam-break-title" className="scroll-mt-6 text-2xl font-bold outline-none">{t("听力前休息")}</h1>
            <p className="mt-4 text-sm leading-7 text-slate-600">{t("笔试已提交。准备好后可随时开始听力。")}</p>
            <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
              <p className="text-sm font-semibold text-slate-700">{t("休息剩余时间")}</p>
              <p role="timer" aria-label={t("休息剩余时间")} aria-live="off" className="mt-1 font-mono text-4xl font-semibold tabular-nums text-indigo-700">{formatDuration(timer.remainingSeconds)}</p>
              {timer.remainingSeconds === 0 && <p role="status" className="mt-2 text-sm text-slate-600">{t("休息时间已到，可以开始听力。")}</p>}
            </div>
            {timed && <p className="mt-4 text-sm text-slate-600">{t("听力作答时间 {0} 分钟", { 0: durations.listening / 60 })}</p>}
            <button data-feature="exam.listening" type="button" onClick={startListening} className={`${primaryButton} mt-6 w-full sm:w-auto`}>{t("开始听力")}</button>
          </section>
        ) : showResults ? (
          <div className="session-content exam-results">{results}</div>
        ) : (
            <div className="session-content">
        <ReadingWorkspace mobile={mobile} articleTools={articleTools} instructions={instructions} question={question} questions={paper.questions} questionIndex={questionIndex} reviewing={finished} onNavigate={goToQuestion} getStatus={questionStatus} translateInline={finished}>
            <section {...swipe} aria-labelledby="question-title" className="question-card relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <header className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1 ref={headingRef} tabIndex={-1} id="question-title" className="question-title scroll-mt-24 text-xl font-bold outline-none sm:text-2xl"><QuestionHeading question={question} index={questionIndex} showSource={!random && !(mobile && article && question.sourceQuestionNumber === questionIndex + 1)} /></h1>
                  {sourcePeriod && <p className="mt-1 text-xs leading-5 text-slate-500">{t("题目来源：{0}", { 0: t(formatPeriod(sourcePeriod)) })}</p>}
                </div>
                <QuestionActions key={question.id} questionId={question.id} question={question} instructions={article ? undefined : instructions} />
              </header>
              <p id="answer-help" className="sr-only">{t(finished ? "考后回顾：可查看正确答案和解析，不能修改答案。" : "考试模式：交卷前不显示正误或解析。选项可修改，也可先跳题。")}</p>
              <QuestionBody question={question} hideInstruction={instructions?.open === false} compact={mobile && article} part={article ? "question" : "all"} lookup={finished}>
                <div className="question-answers mt-7">
                  <QuestionAnswer question={question} selectedOptionId={selectedOptionId} locked={finished} revealAnswer={finished} onSelect={selectOption} showTranslation={!article} />
                </div>
              </QuestionBody>
              {!docked && actions}
            </section>
        </ReadingWorkspace>
            <div className="mt-5 hidden lg:flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-6 text-slate-500">{t(finished ? "已交卷，可查看每道题的答案和解析。" : `已作答 ${answeredCount} 题，未作答 ${unansweredCount} 题。`)}</p>
              {finished ? !lastQuestion && <button data-feature="result.summary" type="button" onClick={() => setShowResults(true)} className={secondaryButton}>{t("返回结算")}</button> : buttonsEnabled && nextUnanswered >= 0 && <button data-feature="practice.incomplete" type="button" onClick={() => goToQuestion(firstIndex + nextUnanswered)} className={secondaryButton}>{t("定位未作答题")}</button>}
            </div>
            </div>
        )}
        {docked && !showResults && (phase === "running" || finished) && actions}
        <footer className="session-progress" aria-label={t("考试进度")}>
          {(phase === "running" || finished) && <>
            <div className="flex justify-between gap-3 text-sm text-slate-600">
              <label htmlFor="exam-progress">{t("已作答")}{answeredCount} / {activeQuestions.length} {t("题")}</label>
              <span>{t(showResults ? "已交卷" : `第 ${questionIndex + 1} 题 / 共 ${paper.questions.length} 题`)}</span>
            </div>
            <progress id="exam-progress" value={answeredCount} max={activeQuestions.length} className="mt-2 block h-2 w-full overflow-hidden rounded-full border-0 [&::-moz-progress-bar]:bg-indigo-600 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:bg-indigo-600" />
          </>}
        </footer>
        </PenProvider>
      </div>
      {confirmation}
    </main>
  );
}
