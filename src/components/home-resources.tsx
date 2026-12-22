"use client";

import { studyPath, useV11 } from "./v11-link";
import { Icon } from "@/app/(study)/icons";
import ExternalLinkIcon from "@/components/external-link-icon";

import { importedBankSummary } from "@/data/bank-catalog";
import { useI18n } from "@/lib/i18n";

export const wohiDictionaryLink = { label: "Wohi词典", href: "https://wohi.applicat.cloud/" } as const;

const toolLinks = [
  { label: "题库词频统计", href: "/frequency" },
  wohiDictionaryLink,
  { label: "PasteBoard Plus", href: "https://pasteboard-plus.applicat.cloud/" },
  { label: "手书", href: "https://tekaku-website.applicat.cloud/" },
  { label: "Pastepin", href: "https://pastepin.applicat.cloud/" },
  { label: "GitHub 主页", href: "https://github.com/Linkyyy" },
];

export function BankHelp({ compact = false }: { compact?: boolean }) {
  const modern = useV11();
  const { t } = useI18n();
  const heading = "font-semibold text-slate-900";
  return <div className={compact ? "space-y-2 text-xs leading-6" : "space-y-4 text-sm leading-7 text-slate-600"}>
    <section>
      <h3 className={heading}>{t("记录与备份")}</h3>
      <p>{t("练习进度先保存在本机。登录后每 5 分钟合并上传改动，交卷时立即同步。可在设置中手动同步或关闭自动同步。学习天数按日本时间计算。")}</p>
    </section>
    <section>
      <h3 className={heading}>{t("成绩估算")}</h3>
      <p>{t("词汇与语法合计 60 分，阅读、听力各 60 分，整卷满分 180，均为练习估分。")}</p>
    </section>
    <section>
      <h3 className={heading}>{t("作答足迹")}</h3>
      <p>{t("题号右上角的小圆点表示曾练习；当前作答仍用颜色显示正误。整篇阅读与长文语法题统一提交后才留下足迹。")}</p>
    </section>
    <section>
      <h3 className={heading}>{t("题库来源")}</h3>
      <p>{t("用户题库已导入")}{importedBankSummary.files} {t("个文件、")}{importedBankSummary.available} {t("道可作答题；资源不完整的")}{importedBankSummary.unavailable} {t("道题暂不参与作答。原创题库不代表官方真题。题量、时长及成绩不等同于正式 JLPT 评分。")}</p>
    </section>
    <section>
      <h3 className={heading}>{t("联系方式")}</h3>
      <p>{t("有问题请联系")} <a href="mailto:link68892@gmail.com" className="break-all font-semibold text-indigo-600 hover:underline">link68892@gmail.com</a></p>
    </section>
    {modern && <section className="jl-help-notice rounded-xl bg-indigo-50 px-4 py-3 text-slate-600">
      <h3 className={`${heading} flex items-center gap-2`}>
        <span className="text-indigo-800"><Icon name="shield" size={18} /></span>
        {t("免责声明")}
      </h3>
      <p className="text-balance wrap-anywhere [&:lang(zh)]:break-keep">{t("网站所有功能永久开源免费，禁止拿来出售盈利。")}</p>
    </section>}
  </div>;
}

export function ToolLinks({ inline = false }: { inline?: boolean }) {
  const modern = useV11();
  const { t } = useI18n();
  return <ul className={inline ? "flex flex-wrap items-center gap-x-3 gap-y-2" : "divide-y divide-slate-200"}>
    {toolLinks.map(({ label, href }) => (
      <li key={href}><a href={studyPath(href, modern)} target="_blank" rel="noopener noreferrer" className={inline
        ? "inline-flex min-h-9 items-center gap-1 font-semibold text-indigo-600 hover:underline"
        : "flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"}>
        {t(label)} <ExternalLinkIcon />
      </a></li>
    ))}
  </ul>;
}
