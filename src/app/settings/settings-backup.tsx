"use client";

import { useRef, useState } from "react";
import { CloudAccountButton } from "@/components/cloud-account";
import HistoryDeletion, { type HistoryDeletionHandle } from "@/components/history-deletion";
import MessageToast, { type FeedbackMessage } from "@/components/message-toast";
import { useI18n } from "@/lib/i18n";
import { useStudyHistory } from "@/lib/study-store";

export default function SettingsBackup() {
  const { t } = useI18n();
  const study = useStudyHistory();
  const historyDeletion = useRef<HistoryDeletionHandle>(null);
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  return <section aria-label={t("账号与数据")} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-bold">{t("账号与数据")}</h2>
      <CloudAccountButton />
    </div>
    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm leading-6 text-slate-600">
      <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-slate-700">{t("备份与估分说明")}</summary>
      <p className="pb-3">{t("登录云备份账号，可保存全部收藏与做题记录，并在其他设备导入。词汇与语法合计 60 分，阅读、听力各 60 分，整卷满分 180，均为练习估分。")}</p>
    </details>
    <button type="button" disabled={!study.ready || Boolean(study.error)} onClick={() => historyDeletion.current?.open()}
      className="min-h-11 text-sm font-semibold text-rose-700 hover:underline disabled:opacity-45">{t("清空做题记录")}</button>
    <HistoryDeletion ref={historyDeletion} onClose={setMessage} />
    <MessageToast message={message} onDismiss={() => setMessage(null)} />
  </section>;
}
