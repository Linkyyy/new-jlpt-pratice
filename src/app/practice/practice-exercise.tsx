"use client";

import { useI18n } from "@/lib/i18n";
import { translatePeriod } from "@/lib/i18n/translate";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from "react";
import type { QuestionStatus } from "./question-overview";
import SessionAnswerCard from "./session-answer-card";
import SessionTopline, { QuestionHeading } from "./session-topline";
import PenProvider from "@/components/pen-provider";
import { useStudyRouter, useV11 } from "@/components/v11-link";
import type { OptionId, PracticeQuestion } from "@/data/practice-question";
import type { PracticePaper } from "@/data/practice-papers";
import PracticeConfirmDialog, { type ConfirmationAction } from "./practice-confirm-dialog";
import ListeningFeedback from "./listening-feedback";
import QuestionAnswer from "./question-answer";
import ReadingWorkspace from "./reading-workspace";
import { articleGroup, usesArticleDrawer } from "./article-questions";
import ReviewToolbar from "./review-toolbar";
import { useQuestionSwipe } from "./use-question-swipe";
import { useQuestionKeyboard } from "./use-question-keyboard";
import { useResultView } from "../(study)/result-report";
import SessionResults, { type SelectedAnswers } from "./session-results";
import QuestionActions from "@/components/question-actions";
import QuestionBody from "@/components/question-body";
import type { StudyAttempt } from "@/lib/study-store";
import { useStudyPersistence } from "./use-study-persistence";
import { useQuestionFontSize } from "./use-question-font-size";
import { useQuestionInstructions } from "./use-question-instructions";
import { isRandomPeriod, questionPeriod } from "@/data/random-practice";
import { formatPeriod } from "@/data/bank-catalog";
import { useUserPreferences } from "@/lib/user-preferences";
import { collectionReturnHref } from "../favorites/review-selection";

interface PracticeExerciseProps {
  paper: PracticePaper;
  initialQuestionIndex?: number;
  initialReview?: boolean;
  attempt: StudyAttempt;
  initialSaveError: string | null;
  onRestart: () => void;
}

interface AnswerState {
  selectedOptionId: OptionId;
  submitted: boolean;
}

const primaryButton = "min-h-12 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";
const secondaryButton = "min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40";

export default function PracticeExercise({ paper, attempt, initialSaveError, onRestart, initialQuestionIndex = 0, initialReview = false }: PracticeExerciseProps) {
  const { t } = useI18n();
  const modern = useV11();
  const router = useStudyRouter();
  const [questionIndex, setQuestionIndex] = useState(initialQuestionIndex);
  const [answers, setAnswers] = useState<Partial<Record<string, AnswerState>>>(attempt.answers);
  const [finished, setFinished] = useState(attempt.status === "completed");
  const resultView = useResultView();
  const [showResults, setShowResults] = useState(attempt.status === "completed" && !initialReview);
  const preferences = useUserPreferences();
  const { instantFeedback, swipeEnabled, buttonsEnabled, keyboardEnabled } = preferences.data.practice;
  const [confirmationAction, setConfirmationAction] = useState<ConfirmationAction | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const previousView = useRef({ questionIndex, showResults });
  const question = paper.questions[questionIndex];
  const random = isRandomPeriod(paper.year);
  const followQuestionOrder = random || paper.source === "favorites";
  const sourcePeriod = followQuestionOrder ? questionPeriod(question) : undefined;
  const returnHref = paper.source === "favorites" ? collectionReturnHref(paper.id) : "/";
  const article = usesArticleDrawer(question, paper.questions);
  const written = article && question.category !== "听力";
  const { mobile, fontSize, setFontSize, savedFontSizes } = useQuestionFontSize(attempt, written);
  const instructions = useQuestionInstructions(paper, question, mobile);
  const [articleTools, setArticleTools] = useState<HTMLDivElement | null>(null);
  const group = articleGroup(paper.questions, question);
  const groupAnswered = group.filter(({ item }) => answers[item.id] !== undefined).length;
  const groupComplete = groupAnswered === group.length;
  const nextGroupDraft = (followQuestionOrder ? group.find(({ item, index }) => index > questionIndex && answers[item.id] === undefined) : undefined)
    ?? group.find(({ item }) => answers[item.id] === undefined);
  const advanceByArticle = article && !followQuestionOrder;
  const nextQuestionIndex = advanceByArticle ? group[group.length - 1].index + 1 : questionIndex + 1;
  const answer = answers[question.id];
  const selectedOptionId = answer?.selectedOptionId ?? null;
  const submitted = answer?.submitted ?? false;
  const listeningFeedback = !finished && question.category === "听力";
  const totalQuestions = paper.questions.length;
  const completedQuestions = paper.questions.filter((item) => answers[item.id]?.submitted).length;
  const percent = Math.round((completedQuestions / totalQuestions) * 100);
  const selectedAnswers = paper.questions.reduce<SelectedAnswers>((selected, item) => {
    const answer = answers[item.id];
    if (answer?.submitted) selected[item.id] = answer.selectedOptionId;
    return selected;
  }, {});
  const remainingQuestions = totalQuestions - completedQuestions;
  // A skipped question may be the final answer, even in the middle of a paper.
  const readyToFinish = modern && !finished && remainingQuestions === 0;
  const firstIncompleteIndex = paper.questions.findIndex((item) => !answers[item.id]?.submitted);
  const lastQuestion = questionIndex === totalQuestions - 1;
  const hasProgress = Object.keys(answers).length > 0 && !finished;
  const previousAnswer = useRef({ id: question.id, submitted });
  const saveError = useStudyPersistence(attempt, paper, question.id, { answers, status: finished ? "completed" : "active", deadline: null, elapsedSeconds: 0, timedOut: false, ...savedFontSizes }, initialSaveError);

  useEffect(() => {
    const previous = previousView.current;
    previousView.current = { questionIndex, showResults };
    if (previous.questionIndex === questionIndex && previous.showResults === showResults) return;
    if (!headingRef.current?.closest("[hidden]")) headingRef.current?.focus({ preventScroll: true });
    if (showResults || !article) headingRef.current?.scrollIntoView({ block: "start" });
  }, [questionIndex, showResults, article]);

  useEffect(() => {
    const previous = previousAnswer.current;
    previousAnswer.current = { id: question.id, submitted };
    if (previous.id !== question.id || previous.submitted || !submitted) return;
    const listening = resultRef.current?.closest(".question-answers")?.querySelector<HTMLElement>(".jl-listening-result, .listening-inline");
    const target = listening ?? resultRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: listening ? "start" : "nearest" });
  }, [question.id, submitted]);

  useEffect(() => {
    if (!hasProgress || !saveError) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasProgress, saveError]);

  function requestConfirmation(action: ConfirmationAction) {
    setConfirmationAction(action);
    dialogRef.current?.showModal();
  }

  function handleHomeClick(event: MouseEvent<HTMLAnchorElement>) {
    // 打开新标签页不会丢失当前页的答案，无需阻拦。
    if (!hasProgress || !saveError || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    requestConfirmation("leave");
  }

  function confirmAction() {
    dialogRef.current?.close();
    if (confirmationAction === "restart") restartPaper();
    if (confirmationAction === "leave") router.push(returnHref);
  }

  function questionStatus(item: PracticeQuestion): QuestionStatus {
    const current = answers[item.id];
    if (!current) return "empty";
    if (!current.submitted) return "draft";
    if (item.correctOptionId === null) return "answered";
    return current.selectedOptionId === item.correctOptionId ? "correct" : "incorrect";
  }

  function goToQuestion(index: number) {
    if (index < 0 || index >= totalQuestions) return;
    setQuestionIndex(index);
    setShowResults(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitAnswers();
  }

  function submitAnswers() {
    if (finished || submitted || selectedOptionId === null) return;
    if (article) {
      if (!groupComplete) return;
      setAnswers((previous) => {
        if (group.some(({ item }) => previous[item.id] === undefined)) return previous;
        const updated = { ...previous };
        for (const { item } of group) updated[item.id] = { selectedOptionId: previous[item.id]!.selectedOptionId, submitted: true };
        return updated;
      });
      return;
    }
    setAnswers((previous) => ({ ...previous, [question.id]: { selectedOptionId, submitted: true } }));
  }

  function selectOption(optionId: OptionId) {
    if (submitted || finished) return;
    setAnswers((previous) => {
      // 快速连点时也只接受第一次已判定的答案，避免依赖旧渲染的 submitted 值。
      if (previous[question.id]?.submitted) return previous;
      return { ...previous, [question.id]: { selectedOptionId: optionId, submitted: instantFeedback && !article } };
    });
  }

  function finishPaper() {
    if (completedQuestions !== totalQuestions) return;
    setFinished(true);
    setShowResults(true);
  }

  function restartPaper() {
    onRestart();
  }

  function advanceQuestion() {
    if (finished) {
      if (lastQuestion) setShowResults(true);
      else goToQuestion(questionIndex + 1);
      return;
    }
    if (article && !submitted) {
      if (groupComplete) submitAnswers();
      else if (selectedOptionId !== null && nextGroupDraft) goToQuestion(nextGroupDraft.index);
      return;
    }
    if (!submitted) {
      submitAnswers();
      return;
    }
    if (readyToFinish) finishPaper();
    else if (nextQuestionIndex < totalQuestions) goToQuestion(nextQuestionIndex);
    else if (remainingQuestions > 0) goToQuestion(firstIncompleteIndex);
    else finishPaper();
  }

  useQuestionKeyboard({
    enabled: keyboardEnabled && !showResults,
    anchorRef: headingRef,
    onSelect: (index) => { const option = question.options[index]; if (option) selectOption(option.id); },
    onAdvance: advanceQuestion,
    onNavigate: (direction) => goToQuestion(questionIndex + direction),
  });

  const swipe = useQuestionSwipe((direction) => goToQuestion(questionIndex + direction), swipeEnabled);

  // On phones the actions share the answer sheet row, outside both scrolling panes.
  const docked = modern && mobile;
  const listeningResult = listeningFeedback && <ListeningFeedback key={question.id} group={group} answers={answers} inline={docked} />;
  const actions = (
    <div className="answer-actions mt-5">
      {buttonsEnabled && <button type="button" onClick={() => goToQuestion(questionIndex - 1)} disabled={questionIndex === 0} className={`${secondaryButton} jl-previous`}>{t("← 上一题")}</button>}
      {finished ? (
        docked && lastQuestion
          ? <button data-feature="result.summary" type="button" onClick={advanceQuestion} className={`${primaryButton} flex-1`}>{t("返回结算")}</button>
          : !lastQuestion && buttonsEnabled && <button type="button" onClick={advanceQuestion} className={`${primaryButton} flex-1`}>{t("下一题 →")}</button>
      ) : article && !submitted ? (
        !groupComplete && buttonsEnabled && selectedOptionId !== null && nextGroupDraft ? <button type="button" onClick={advanceQuestion} className={`${primaryButton} flex-1`}>{t("下一小题 →")}</button> : <button data-feature="practice.group" type="submit" form={docked ? "jl-practice-form" : undefined} disabled={!groupComplete} className={`${primaryButton} flex-1`}>{t(question.category === "听力" ? "提交本组答案" : "提交本篇答案")}{!groupComplete && group.length > 1 && <span className="lg:hidden"> · {groupAnswered}/{group.length}</span>}</button>
      ) : !submitted ? (
        <>
          {!instantFeedback && <button type="submit" form={docked ? "jl-practice-form" : undefined} disabled={selectedOptionId === null} className={`${primaryButton} flex-1`}>{t("提交答案")}</button>}
          {instantFeedback && <p className="flex-1 self-center text-sm text-slate-500">{t("点击选项即可查看解析")}</p>}
          {buttonsEnabled && !lastQuestion && <button type="button" onClick={() => goToQuestion(questionIndex + 1)} className={`${secondaryButton} jl-skip`}>{t("跳过")}</button>}
        </>
      ) : readyToFinish ? (
        <button data-feature="practice.finish" type="button" onClick={finishPaper} className={`${primaryButton} flex-1`}>{t("完成并交卷")}</button>
      ) : nextQuestionIndex < totalQuestions ? (
        buttonsEnabled && <button type="button" onClick={advanceQuestion} className={`${primaryButton} flex-1`}>{t(advanceByArticle ? "下一篇 →" : "下一题 →")}</button>
      ) : remainingQuestions > 0 ? (
        buttonsEnabled && <button data-feature="practice.incomplete" type="button" onClick={() => goToQuestion(firstIncompleteIndex)} className={`${primaryButton} flex-1`}>{t("继续未完成题（")}{remainingQuestions}）</button>
      ) : <button data-feature="practice.finish" type="button" onClick={finishPaper} className={`${primaryButton} flex-1`}>{t("完成并交卷")}</button>}
    </div>
  );

  const results = showResults && <SessionResults paper={paper} view={resultView} saveError={saveError}
    answers={selectedAnswers} headingRef={headingRef} onReview={goToQuestion} onRestart={() => requestConfirmation("restart")} />;
  const confirmation = <PracticeConfirmDialog dialogRef={dialogRef} action={confirmationAction} onConfirm={confirmAction} onClose={() => setConfirmationAction(null)} progressSaved={!saveError} />;

  if (modern && results) return <>{results}{confirmation}</>;

  return (
    <main className="session-page min-h-screen bg-slate-50 px-4 py-4 font-sans text-slate-900 sm:px-8 sm:py-6">
      <div className="session-layout" style={{ "--practice-font-size": `${fontSize}px` } as CSSProperties}>
        <PenProvider questionId={question.id}>
        <header className="session-header mb-8">
          {saveError && <p role="alert" className="session-save-error mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t(saveError)} {t("当前作答尚未保存，请勿关闭页面。")}</p>}
          <SessionTopline paper={paper} level={question.level} returnHref={returnHref} onHomeClick={handleHomeClick}
            articleToolsRef={mobile && written && !showResults ? setArticleTools : undefined} />
          <p className="hidden lg:block mb-4 text-sm text-slate-500">{t(paper.sourceLabel ?? "原创模拟题库")} · {t(finished ? "复习模式" : "练习模式")} · {t(paper.typeLabel)} · {t(finished ? "原答案与解析" : article ? "本篇小题统一提交" : instantFeedback ? "点击选项即判定并锁定答案" : "手动提交后显示解析并锁定答案")}</p>
          {Boolean(paper.excludedCount) && <p className="hidden lg:block mb-4 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">{t("该场次当前有")}{paper.excludedCount} {t("题缺少配套资源或数据不完整，未计入本次可作答题目；详见题库导入报告。")}</p>}

        </header>

        {finished && !showResults && <ReviewToolbar onReturn={() => setShowResults(true)} />}
        {!docked && listeningResult}
        <SessionAnswerCard paper={paper} mode="practice" reviewing={finished} trigger={t(`答题卡 · 已提交 ${completedQuestions}/${totalQuestions}`)}
          questionIndex={questionIndex} getStatus={questionStatus} onSelect={goToQuestion} fontSize={fontSize} onFontSizeChange={setFontSize} />
        <div className="session-content">
        {showResults ? (
          results
        ) : (
          <>
        <ReadingWorkspace mobile={mobile} articleTools={articleTools} instructions={instructions} question={question} questions={paper.questions} questionIndex={questionIndex} reviewing={finished} onNavigate={goToQuestion} getStatus={questionStatus} translateInline={finished || group.every(({ item }) => answers[item.id]?.submitted)}>
        <section {...swipe} aria-labelledby="question-title" className="question-card relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <header className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 ref={headingRef} tabIndex={-1} id="question-title" className="question-title scroll-mt-6 text-xl font-bold outline-none sm:text-2xl"><QuestionHeading question={question} index={questionIndex} showSource={!followQuestionOrder && !(mobile && article && question.sourceQuestionNumber === questionIndex + 1)} /></h1>
              {sourcePeriod && <p className="mt-1 text-xs leading-5 text-slate-500">{t("题目来源：{0}", { 0: t(formatPeriod(sourcePeriod)) })}</p>}
            </div>
            <QuestionActions key={question.id} questionId={question.id} question={question} instructions={article ? undefined : instructions} />
          </header>
          <p id="answer-help" className="sr-only">{t(finished ? "解析回顾：本次练习已交卷，答案不可修改。" : submitted ? "本题已提交，答案已锁定。查看解析后可继续作答或交卷。" : article ? "先完成本篇所有小题，再一次提交本篇答案。切换小题会保留选择。" : instantFeedback ? "点击选项立即显示答案和解析，并锁定本题；已有草稿可再次点击已选项进行判定。" : "选择答案后提交，切题会保留选择。")}</p>
          <form key={`answer-${question.id}`} id={docked ? "jl-practice-form" : undefined} onSubmit={handleSubmit}>
            <QuestionBody question={question} hideInstruction={instructions?.open === false} compact={mobile && article} part={article ? "question" : "all"} lookup={submitted || finished}>
              <div className="question-answers mt-7">
                <QuestionAnswer question={question} selectedOptionId={selectedOptionId} locked={submitted || finished} revealAnswer={submitted || finished} onSelect={selectOption} feedbackRef={resultRef} showTranslation={!article} announceFeedback={!listeningFeedback} listeningResult={docked && listeningResult} />
              </div>
            </QuestionBody>

            {article && !finished && !submitted && <p role="status" className="mt-4 text-sm text-slate-500 max-lg:sr-only">{t("本篇已选择")}{groupAnswered} / {group.length} {t("题，全部选择后统一提交判定。")}</p>}
            {!docked && actions}
          </form>
        </section>
        </ReadingWorkspace>
        <div className="mt-5 hidden lg:flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-slate-500">{t(finished ? "本次练习已完成，可切题回顾解析。" : remainingQuestions === 0 ? "所有题目已提交，可以交卷查看成绩汇总。" : `还有 ${remainingQuestions} 题未提交。已选择的题目提交后才计入进度。`)}</p>
          {!lastQuestion && !readyToFinish && (finished ? <button data-feature="result.summary" type="button" onClick={() => setShowResults(true)} className={secondaryButton}>{t("返回结算")}</button> : remainingQuestions === 0 ? <button data-feature="practice.finish" type="button" onClick={finishPaper} className={primaryButton}>{t("完成并交卷")}</button> : buttonsEnabled && submitted && firstIncompleteIndex !== questionIndex ? <button data-feature="practice.incomplete" type="button" onClick={() => goToQuestion(firstIncompleteIndex)} className={secondaryButton}>{t("继续未完成题（")}{remainingQuestions}）</button> : null)}
        </div>
        </>
        )}
        </div>
        {docked && !showResults && actions}
        <footer className="session-progress" aria-label={t("练习进度")}>
          <div className="mt-5 flex justify-between text-sm text-slate-600">
            <label htmlFor="answer-progress">{t("答题进度")}</label>
            <span>{completedQuestions} / {totalQuestions} · {percent}%</span>
          </div>
          <progress
            id="answer-progress"
            value={completedQuestions}
            max={totalQuestions}
            className="mt-2 block h-2 w-full overflow-hidden rounded-full border-0 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-indigo-600 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-indigo-600"
          />
        </footer>
        <p className="hidden lg:col-span-2 lg:block mt-5 text-center text-xs leading-6 text-slate-500">
          {t(paper.level)} · {translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t)} · {t(paper.sourceLabel ?? "原创模拟题库")} · {t(paper.typeLabel)}{t("。进度与成绩保存在当前浏览器。")}</p>
        </PenProvider>
      </div>
      {confirmation}
    </main>
  );
}
