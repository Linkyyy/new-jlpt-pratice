"use client";

import CloudBackup from "@/components/cloud-backup";
import { useFavorites } from "@/lib/favorites-store";
import { useI18n } from "@/lib/i18n";
import { useStudyHistory } from "@/lib/study-store";

export default function SettingsBackup() {
  const { t } = useI18n();
  const favorites = useFavorites(), study = useStudyHistory();
  const disabled = !favorites.ready || !study.ready || Boolean(favorites.error || study.error);
  return <section aria-label={t("云备份")} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <CloudBackup disabled={disabled} />
    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm leading-6 text-slate-600">
      <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-slate-700">{t("备份与估分说明")}</summary>
      <p className="pb-3">{t("登录云备份账号，可保存全部收藏与做题记录，并在其他设备导入。词汇与语法合计 60 分，阅读、听力各 60 分，整卷满分 180，均为练习估分。")}</p>
    </details>
  </section>;
}
