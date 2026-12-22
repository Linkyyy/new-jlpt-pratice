"use client";

import { useI18n } from "@/lib/i18n";

import type { RefObject } from "react";

export type ConfirmationAction = "leave" | "restart" | "submit" | "submit-written";

interface PracticeConfirmDialogProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  action: ConfirmationAction | null;
  onConfirm: () => void;
  onClose: () => void;
  sessionLabel?: "练习" | "考试";
  countdownContinues?: boolean;
  unansweredCount?: number;
  progressSaved?: boolean;
}

export default function PracticeConfirmDialog({
  dialogRef,
  action,
  onConfirm,
  onClose,
  sessionLabel = "练习",
  countdownContinues = false,
  unansweredCount = 0,
  progressSaved = false,
}: PracticeConfirmDialogProps) {
  const { t } = useI18n();
  const restarting = action === "restart";
  const submittingWritten = action === "submit-written";
  const submitting = action === "submit" || submittingWritten;
  const submitTitle = submittingWritten ? "确认提交笔试？" : "确认提交试卷？";
  const submitNotice = submittingWritten ? "笔试答案将锁定，接下来进入休息时间。" : "交卷后所有答案都会锁定，无法修改。";

  return (
    <dialog
      ref={dialogRef}
      onClose={() => {
        // close 事件异步派发；快速重新打开时，不清空新弹窗的操作类型。
        if (!dialogRef.current?.open) onClose();
      }}
      aria-labelledby="confirmation-title"
      aria-describedby="confirmation-description"
      className="mobile-drawer fixed inset-0 m-auto max-h-[90vh] w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <h2 id="confirmation-title" className="text-xl font-bold">{t(submitting ? submitTitle : restarting ? `重新${sessionLabel}这份试卷？` : `离开当前${sessionLabel}？`)}</h2>
      <p id="confirmation-description" className="mt-3 text-sm leading-7 text-slate-600">
        {t(submitting ? `${unansweredCount > 0 ? `还有 ${unansweredCount} 题未作答，将按未得分计算。` : "所有题目均已作答。"}${submitNotice}` : restarting ? `将开始新的一次${sessionLabel}，已保存的记录和成绩会保留。` : progressSaved ? `进度已保存在当前浏览器，可从首页继续。${countdownContinues ? "离开后考试仍会计时。" : ""}` : "当前作答尚未保存，离开可能丢失进度。")}
      </p>
      <form method="dialog" className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button autoFocus className="min-h-12 flex-1 rounded-xl border border-slate-300 px-4 py-3 font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{t(submitting ? "继续作答" : restarting ? "保留成绩" : `继续${sessionLabel}`)}</button>
        <button data-feature={submittingWritten ? "exam.written" : submitting ? "practice.confirm" : restarting ? "result.restart" : "nav.home"} type="button" onClick={onConfirm} className="min-h-12 flex-1 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{t(submitting ? submittingWritten ? "确认提交笔试" : "确认交卷" : restarting ? `确认重新${sessionLabel}` : progressSaved ? "返回首页" : "放弃并返回首页")}</button>
      </form>
    </dialog>
  );
}
