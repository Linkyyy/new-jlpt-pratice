"use client";

import { studyPath, useV11 } from "@/components/v11-link";
import Form from "next/form";
import { useState } from "react";
import FloatingSettings from "@/components/floating-settings";
import { useI18n } from "@/lib/i18n";
import {
  collectionPracticeLimit, collectionPracticeLimits, collectionPracticeOrder, collectionPracticeOrders,
  type CollectionPracticeLimit,
} from "./collection-practice";
import type { CollectionView } from "./review-selection";

export default function CollectionPracticeOptions({ view, folder, category, level, count }: {
  view: CollectionView;
  folder: string;
  category: string;
  level: string;
  count: number;
}) {
  const modern = useV11();
  const { t } = useI18n();
  const [order, setOrder] = useState(() => collectionPracticeOrder(view, null));
  const [limit, setLimit] = useState<CollectionPracticeLimit>();
  const title = view === "mistakes" ? "练习当前错题" : view === "due" ? "开始到期复习" : "练习当前收藏";
  const selectClass = "mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600";
  const selectedLimit = collectionPracticeLimit(order, limit);
  const target = selectedLimit === "all" ? count : Math.min(count, Number(selectedLimit));

  return <FloatingSettings title={t(title)}
    triggerClassName="relative flex min-h-9 shrink-0 items-center gap-1 after:absolute after:inset-x-0 after:-inset-y-1 whitespace-nowrap rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
    trigger={<><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="m9 5 11 7-11 7Z" /></svg>{t("练习")}</>}>
    <Form action={studyPath("/favorites/practice", modern)} prefetch={false} className="space-y-4">
      <input type="hidden" name="view" value={view} />
      <input type="hidden" name="folder" value={folder} />
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="level" value={level} />
      <input type="hidden" name="fresh" value="1" />
      <label className="block text-sm font-semibold">{t("出题顺序")}
        <select data-feature="collection.filter" name="order" value={order} onChange={event => setOrder(collectionPracticeOrder(view, event.target.value))} className={selectClass}>
          {collectionPracticeOrders.map(item => <option key={item.value} value={item.value}>{t(item.label)}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold">{t("练习题量")}
        <select data-feature="collection.filter" name="limit" value={selectedLimit} onChange={event => setLimit(collectionPracticeLimit(order, event.target.value))} className={selectClass}>
          {collectionPracticeLimits.map(value => <option key={value} value={value}>{value === "all" ? t("全部") : t("约 {0} 题", { 0: value })}</option>)}
        </select>
      </label>
      <p className="text-xs leading-5 text-slate-600">{t("当前筛选有 {0} 道可练题。", { 0: count })} {target < count && t("共用文章或音频的题目整组纳入，实际题量可能略多。")}</p>
      {order === "wrong" && <p className="text-xs leading-5 text-slate-600">{t("共用文章或音频时，按组内最高错误次数排序。")}</p>}
      <button data-feature={view === "due" ? "collection.review" : "collection.start"} type="submit" className="min-h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{t("开始新练习")}</button>
    </Form>
  </FloatingSettings>;
}
