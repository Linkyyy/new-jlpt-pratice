import { useEffect, useMemo, useRef, useState } from "react";
import { bankSources, formatPeriod, importedBankSummary } from "@/data/bank-catalog";
import { examTimings, getExamDuration, practiceModes, type ExamQuestionCounts } from "@/data/practice-modes";
import { RANDOM_PERIOD } from "@/data/random-practice";
import { questionTrails, studyScore, studyAttemptUrl, type StudyData } from "@/lib/study-store";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./icons";
import { freshPaper, matchesPaper, resolveSelection, type Selection } from "./selection";

interface PickerProps {
  data: StudyData;
  initial: Selection;
  busy: boolean;
  onStart: (url: string, next: Selection) => void;
  onDismiss: () => void;
}

// Edits are a local draft. Dismissing the sheet never changes the saved paper.
export default function PaperPicker({ data, initial, busy, onStart, onDismiss }: PickerProps) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(initial);
  const handle = useRef<HTMLElement>(null);
  const dragOrigin = useRef<number | null>(null);
  const [dates, setDates] = useState(false);
  const dateButton = useRef<HTMLButtonElement>(null);
  const { mode, examTiming = "timed" } = draft;
  const { source, level, levels, periods, year, random, options, active } = resolveSelection(draft);
  const type = active.value;
  const selection = { ...draft, source, level, year, type };
  const update = (patch: Partial<Selection>) => setDraft({ ...selection, ...patch });
  useEffect(() => {
    const el = dialog.current!;
    const grip = handle.current!;
    // Avoid starting a native fling on the drag handle. A fling can consume
    // the next tap even after the sheet has disappeared.
    function onDrag(event: TouchEvent) {
      if (dragOrigin.current !== null && event.touches.length === 1 && event.cancelable)
        event.preventDefault();
    }
    grip.addEventListener("touchmove", onDrag, { passive: false });
    el.showModal();
    return () => {
      grip.removeEventListener("touchmove", onDrag);
      el.close();
    };
  }, []);
  useEffect(() => {
    if (dates)
      dialog.current?.querySelector<HTMLButtonElement>("header button")?.focus({ preventScroll: true });
  }, [dates]);
  function chooseDate(value?: string) {
    if (value) update({ year: value });
    setDates(false);
    requestAnimationFrame(() => dateButton.current?.focus({ preventScroll: true }));
  }
  const dismiss = () => (dates ? chooseDate() : onDismiss());
  const matching = data.attempts
    .filter((a) => matchesPaper(a, selection))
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
  const sectionCounts: ExamQuestionCounts = {};
  for (const item of options) {
    if (item.category && (type === "all" || item.value === type)) sectionCounts[item.category] = item.count;
  }
  const totalMinutes = getExamDuration(level, sectionCounts, source === "original") / 60;

  const quantity = (count: number, approx: boolean) => t(approx ? "约 {0} 题" : "{0} 题", { 0: count });
  const startLabel = pending ? "继续上次" : mode === "exam" ? "进入考试准备" : "开始练习";
  function start(fresh = false) {
    if (!busy && active.count)
      onStart(!fresh && pending ? studyAttemptUrl(pending) : freshPaper(selection), selection);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="picker-title"
      className="jl-picker"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="jl-picker-content">
        <header
          ref={handle}
          onPointerDown={(event) => {
            if (event.pointerType !== "touch" || (event.target as HTMLElement).closest("button")) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragOrigin.current = event.clientY;
          }}
          onPointerCancel={() => {
            dragOrigin.current = null;
          }}
          onPointerUp={(event) => {
            if (dragOrigin.current !== null && event.clientY - dragOrigin.current > 70) dismiss();
            dragOrigin.current = null;
          }}
        >
          {dates && (
            <button type="button" aria-label={t("返回")} onClick={() => chooseDate()}>
              <Icon name="arrow" />
            </button>
          )}
          <h2 id="picker-title">{t(dates ? "场次／版本" : "选择试卷")}</h2>
          <button type="button" aria-label={t("关闭")} onClick={onDismiss}>
            <Icon name="close" />
          </button>
        </header>
        {dates ? (
          <div className="jl-period-grid">
            {[RANDOM_PERIOD, ...periods].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={year === value}
                onClick={() => chooseDate(value)}
              >
                {value === RANDOM_PERIOD && <Icon name="shuffle" size={18} />}
                {t(value === RANDOM_PERIOD ? "全部题库随机" : formatPeriod(value))}
              </button>
            ))}
          </div>
        ) : (
          <form
            className="jl-builder"
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <div className="jl-picker-scroll">
              <div className="jl-mode" role="group" aria-label={t("作答模式")}>
                {practiceModes.map((m) => (
                  <button
                    type="button"
                    key={m.value}
                    aria-pressed={mode === m.value}
                    onClick={() => update({ mode: m.value })}
                  >
                    <Icon name={m.value === "practice" ? "all" : "time"} size={18} />
                    {t(m.label)}
                  </button>
                ))}
              </div>
              <fieldset>
                <legend>{t("日语等级")}</legend>
                <div className="jl-levels">
                  {levels.map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={level === l}
                      onClick={() => update({ level: l })}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>{t("题库来源")}</legend>
                <div className="jl-banks">
                  {bankSources.map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      disabled={item.value === "imported" && !importedBankSummary.available}
                      aria-pressed={source === item.value}
                      onClick={() => update({ source: item.value })}
                    >
                      {t(item.label)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <button
                className="jl-date-button"
                type="button"
                ref={dateButton}
                onClick={() => setDates(true)}
              >
                <Icon name={random ? "shuffle" : "calendar"} />
                <span>{t("场次／版本")}</span>
                <strong>{t(formatPeriod(year))}</strong>
                <Icon name="next" size={17} />
              </button>
              <fieldset>
                <legend>{t("题目类型")}</legend>
                <div className="jl-types">
                  {options.map((item) => (
                    <button
                      type="button"
                      key={item.value}
                      disabled={!item.count}
                      aria-pressed={type === item.value}
                      onClick={() => update({ type: item.value })}
                    >
                      {t(item.label)}
                      <small>{item.count ? quantity(item.count, item.approximate) : "—"}</small>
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
                  {examTimings.map((item) => (
                    <label key={item.value}>
                      <input
                        type="radio"
                        name="timing"
                        checked={examTiming === item.value}
                        onChange={() => update({ examTiming: item.value })}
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
              {(completedCount > 0 || best) && (
                <details className="jl-trails">
                  <summary>
                    {t("本卷历史足迹")} ·{" "}
                    {random
                      ? t("累计已练 {0} 题", { 0: completedCount })
                      : t("累计已练 {0}/{1} 题", {
                          0: Math.min(completedCount, active.count),
                          1: active.count,
                        })}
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
            </div>
            <div className="jl-picker-actions">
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
                <button type="submit" aria-busy={busy} disabled={busy || !active.count}>
                  {busy ? t("正在打开") : t(startLabel)}
                  {!busy && !pending && " · " + quantity(active.count, active.approximate)}
                  <Icon name="arrow" size={21} />
                </button>
                {pending && (
                  <button type="button" onClick={() => start(true)} disabled={busy || !active.count}>
                    {t("重新开始")}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
