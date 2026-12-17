"use client";

import ExternalLinkIcon from "@/components/external-link-icon";
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import Pagination from '@/components/pagination';
import { usePaginationScroll } from '@/components/use-pagination-scroll';
import {useI18n} from '@/lib/i18n';
import type {FrequencyTermReview} from '@/lib/bank-frequency.mjs';
const labels={polysemy:'多义词',token:'可疑分词',level:'分级待核对'};
type Result={revision:string;summary:Record<string,number>;total:number;page:number;pages:number;items:{key:string;label:string;reading:string;pos:string;kind:string;review:FrequencyTermReview;definition?:{meaning:string};levels:string[]}[]};
export default function QualityReview() {
  const results = useRef<HTMLElement>(null);
  const {t}=useI18n();const [flag,setFlag]=useState('token'),[page,setPage]=useState(1),[q,setQ]=useState(''),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
  const goToPage = usePaginationScroll(results, loading ? undefined : result?.page, page => {
    setLoading(true);
    setPage(page);
  });
  useEffect(()=>{const abort=new AbortController();fetch('/api/feedback/quality?'+new URLSearchParams({flag,page:String(page),q}),{cache:'no-store',signal:abort.signal}).then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error);return data as Result;}).then(data=>{if(!abort.signal.aborted){setResult(data);setError('');}},cause=>{if(!abort.signal.aborted){setResult(null);setError(cause.message??'连接失败，请检查网络后重试。');}}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});return()=>abort.abort();},[flag,page,q,retry]);
  return <section ref={results} aria-label={t('词条质量复核')} className="space-y-3"><p className="text-xs leading-6 text-slate-500">{t('复核标记表示需要检查，不代表词条一定有错。未分级词条不按试卷等级猜测。')}</p><div className="flex flex-wrap gap-2">{(['all','token','polysemy','level'] as const).map(value=><button type="button" key={value} aria-pressed={flag===value} onClick={()=>{if(value===flag&&page===1)return;setLoading(true);setPage(1);setFlag(value);}} className={`min-h-10 rounded-full px-3 text-sm ${flag===value?'bg-indigo-600 text-white':'border border-slate-200 bg-white text-slate-600'}`}>{t(value==='all'?'全部':labels[value])}{value!=='all'&&result?.summary?` ${result.summary[value]}`:''}</button>)}</div><form className="flex gap-2" onSubmit={event=>{event.preventDefault();setLoading(true);setPage(1);setQ(String(new FormData(event.currentTarget).get('q')??'').trim());setRetry(value=>value+1);}}><input name="q" aria-label={t('搜索待复核词条')} maxLength={80} placeholder={t('搜索待复核词条')} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"/><button className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm text-indigo-600">{t('搜索')}</button></form>
    {error&&<p role="alert" className="text-sm text-rose-700">{t(error)}</p>}{loading?<p role="status" className="text-sm text-slate-500">{t('正在加载……')}</p>:result&&<><p className="text-xs text-slate-500">{t('共 {0} 条',{0:result.total})} · {t('核对版本')} {result.revision.slice(0,8)}</p><div data-page-results tabIndex={-1} className="scroll-mt-4 space-y-3 outline-none">{result.items.map(item=><article key={item.key} className="rounded-xl border border-slate-200 bg-white p-4"><Link href={'/frequency?'+new URLSearchParams({kind:item.kind,q:item.label,entry:item.key})} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-600" lang="ja">{item.label} <ExternalLinkIcon /></Link><p className="mt-1 text-xs text-slate-500">{item.reading} · {t(item.pos)} · {item.levels.join(' / ')||t('未分级')}</p><p className="mt-2 text-xs leading-6 text-slate-600">{item.definition?.meaning||t('释义待补充')}</p><ul className="mt-2 space-y-1 text-xs text-amber-800">{item.review.reasons.map(reason=><li key={reason}>{t(reason)}</li>)}</ul><p className="mt-2 text-xs text-slate-500">{t('出现 {0} 次 · 覆盖 {1} 题 · {2} 个场次',{0:item.review.occurrences,1:item.review.questions,2:item.review.papers})}</p></article>)}</div>
    <Pagination
      label="词条质量复核分页"
      page={result.page}
      pageCount={result.pages}
      onPageChange={goToPage}
    /></>}
  </section>;
}
