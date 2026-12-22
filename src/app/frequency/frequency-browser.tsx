"use client";

import ExternalLinkIcon from "@/components/external-link-icon";

import TermStudyCollection, {TermStudyActions} from './term-study';
import TermFeedback from './term-feedback';
import TermProvenance from './term-provenance';
import FilterPresets from './filter-presets';
import FrequencyDisplaySettings from './frequency-display-settings';
import {defaultFrequencyDisplay,useUserPreferences} from '@/lib/user-preferences';
import type {TermCardExample} from '@/lib/term-study-data';
import SourceExcerpt from './source-excerpt';
import {parseTermStudyKey, termStudyKey} from '@/lib/term-study-data';
import FrequencyPdfOptionsDialog from './frequency-pdf-options';
import { defaultFrequencyPdfOptions, type FrequencyPdfOptions } from '@/lib/frequency-pdf-options.mjs';
import Link from '@/components/v11-link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import LoadingSkeleton from '@/components/loading-skeleton';
import Pagination from '@/components/pagination';
import { usePaginationScroll } from '@/components/use-pagination-scroll';
import FloatingSettings from '@/components/floating-settings';
import { useI18n } from '@/lib/i18n';
import { defaultFrequencyFilters, frequencyLevelScopes, frequencySort, parseFrequencyFilters, type FrequencyDefinition, type FrequencyFilters, type FrequencyMetadata, type FrequencyResult, type FrequencyRow, type FrequencySubtype } from '@/lib/bank-frequency.mjs';

const fieldClass = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500';
const selectClass = `mt-2 ${fieldClass}`;
const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40';
const textActionClass = 'inline-flex min-h-9 items-center justify-center gap-1 whitespace-nowrap px-2 text-xs font-semibold leading-5 text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500';
const categories = [['vocabulary', '词汇'], ['grammar', '语法'], ['reading', '阅读'], ['listening', '听力']];
const kindLabels = [['word', '单词'], ['grammar', '语法表达'], ['idiom', '惯用句']] as const;
const levelScopeLabels: Record<string, string> = { all: '全部词条（不排除低等级）', N1: 'N1 独有（N2–N5 未出现）', N2: 'N2 及以上独有（N3–N5 未出现）', N3: 'N3 及以上独有（N4–N5 未出现）', N4: 'N4 及以上独有（N5 未出现）' };

function periodLabel(period: string, t: (value: string) => string) {
  return /^\d{6}$/.test(period) ? t(`${period.slice(0, 4)}年${Number(period.slice(4))}月`) : t(`${period} 原创版`);
}
function subtypeLabel(subtype: FrequencySubtype, t: (value: string, params?: Record<string, string | number>) => string) {
  return [t(subtype.label), subtype.level, subtype.problem && t('问题 {0}', { 0: subtype.problem })].filter(Boolean).join(' · ');
}
function DefinitionText({definition, full = false}: {definition: FrequencyDefinition; full?: boolean}) {
  const {t} = useI18n();
  return <div className="mt-2 space-y-1 text-xs leading-6 text-slate-600" lang="zh-CN"><p className={full ? 'whitespace-pre-line' : 'line-clamp-3'}>{full && definition.senses?.length ? t('词条义项，需结合原题判断') : definition.meaning || t('释义待补充')}</p>{full&&!!definition.senses?.length&&<ul className="space-y-2">{definition.senses.map((sense,index)=><li key={index}><a href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(sense.word)}#日語`} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-600 underline" lang="ja">{sense.word}</a>{sense.pos && <span className="ml-1 text-slate-400">（{t(sense.pos)}）</span>}：{sense.meaning}</li>)}</ul>}{definition.usage && <p className={full ? '' : 'line-clamp-4'}><span className="font-semibold">{t('用法')}：</span>{definition.usage}</p>}{full && (definition.source === 'wiktionary' && definition.word ? <a href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(definition.word)}#日語`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center text-indigo-600 underline">{t('中文维基词典 · CC BY-SA 4.0')}</a> : definition.source === 'wiktionary' ? <p className="text-slate-400">{t('中文维基词典 · CC BY-SA 4.0')}</p> : definition.source === 'editorial' ? <p className="text-slate-400">{t('站内学习释义；具体含义请结合原题。')}</p> : <p className="text-slate-400">{t('未收录可靠释义，暂不自动推测。')}</p>)}</div>;
}
function TermLabel({row, onSelect}: {row: FrequencyRow; onSelect: () => void}) {
  const {t} = useI18n();
  return <><button data-feature="frequency.detail" onClick={onSelect} className="max-w-full break-words text-left font-semibold text-slate-900 hover:text-indigo-600 hover:underline" lang="ja">{row.label}</button><p className="mt-1 break-words text-xs font-normal text-slate-500"><span lang="ja">{row.reading}</span>{row.reading && ' · '}{(row.partsOfSpeech ?? [row.pos]).map(pos => t(pos)).join(" / ")}{row.compound && ` · ${t('复合词')}`}{row.mimetic && ` · ${t('拟声拟态词')}`}<span className="ml-2 whitespace-nowrap text-indigo-600">{row.referenceLevels?.length ? row.referenceLevels.join(' / ') : t('未分级')}{row.referenceBasis === 'editorial' && <span title={t('站内复核的学习估级，不是公开词表给出的等级。')}>{t('（估级）')}</span>}</span></p></>;
}
function queryString(filters: FrequencyFilters) {
  const params = new URLSearchParams();
  for (const key of Object.keys(defaultFrequencyFilters) as (keyof FrequencyFilters)[]) {
    if (filters[key] !== defaultFrequencyFilters[key]) params.set(key, String(filters[key]));
  }
  return params.toString();
}
function useFrequencyRequest(query: string, requestKey: string, revision: string) {
  const [state, setState] = useState<{ key: string; data?: FrequencyResult; error?: string }>({ key: '' });
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/frequency?${query}${query ? '&' : ''}index=${encodeURIComponent(revision)}`, { signal: abort.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? '词频统计暂时无法加载，请重试。');
      return body as FrequencyResult;
    }).then(data => { if (!abort.signal.aborted) setState({ key: requestKey, data }); })
      .catch(error => { if (!abort.signal.aborted) setState({ key: requestKey, error: error instanceof Error ? error.message : '词频统计暂时无法加载，请重试。' }); });
    return () => abort.abort();
  }, [query, requestKey, revision]);
  return state.key === requestKey ? { data: state.data, error: state.error, loading: false } : { data: undefined, error: undefined, loading: true };
}

function cardExample(detail:NonNullable<FrequencyResult['detail']>):TermCardExample|undefined {
  const example=detail.examples.find(item=>item.available&&item.preview?.excerpts?.length);
  if(!example)return undefined;
  return {text:example.preview!.excerpts![0].text,path:'/practice?'+new URLSearchParams({source:example.source,level:example.level,year:example.period,type:example.category,mode:'practice',question:example.id}),label:`${example.level} · ${example.period} · ${example.number??''}`};
}

function FrequencyDetail({ query, id, entry, metadata, onClose }: { query: string; id?: number; entry?: string; metadata: FrequencyMetadata; onClose: () => void }) {
  const { t } = useI18n(),preferences=useUserPreferences(),display=preferences.data.frequency??defaultFrequencyDisplay;
  const dialog = useRef<HTMLDialogElement>(null);
  const [retry, setRetry] = useState(0);
  const [examplePage, setExamplePage] = useState(1);
  const [examplePaper, setExamplePaper] = useState('all');
  const params = new URLSearchParams(query);
  if (entry) params.set('entry', entry); else if (id !== undefined) params.set('term', String(id));
  params.set('examplePage', String(examplePage));
  if (examplePaper !== 'all') params.set('examplePaper', examplePaper);
  const url = params.toString();
  const { data, error, loading } = useFrequencyRequest(url, `${url}:${retry}`, metadata.revision);
  const goToExamplePage = usePaginationScroll(dialog, data?.detail?.examplePage, setExamplePage);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} onClose={onClose} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) event.currentTarget.close();
  }} aria-labelledby="frequency-detail-title" className="mobile-drawer fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/40 sm:p-6">
    <div className="flex items-start justify-between gap-3"><h2 id="frequency-detail-title" className="text-xl font-bold">{data?.detail?.label ?? t('词条出处')}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={t('关闭')} className={`${buttonClass} shrink-0 px-3`}>✕</button></div>
    {loading ? <div className="mt-5"><LoadingSkeleton label="正在加载词频统计……" /></div> : error ? <div role="alert" className="mt-5"><p>{t(error)}</p><button className={`${buttonClass} mt-3`} onClick={() => setRetry(value => value + 1)}>{t('重试')}</button></div> : data?.detail ? <>
      <p className="mt-3 text-xs font-semibold text-indigo-600"><span lang="ja">{data.detail.reading}</span>{data.detail.reading && ' · '}{(data.detail.partsOfSpeech ?? [data.detail.pos]).map(pos => t(pos)).join(" / ")}{data.detail.compound && ` · ${t('复合词')}`}{data.detail.mimetic && ` · ${t('拟声拟态词')}`}<span className="ml-2 whitespace-nowrap">{data.detail.referenceLevels?.length ? data.detail.referenceLevels.join(' / ') : t('未分级')}{data.detail.referenceBasis === 'editorial' && <span title={t('站内复核的学习估级，不是公开词表给出的等级。')}>{t('（估级）')}</span>}</span></p>
      {!!data.detail.aliases?.length && <p className="mt-2 text-xs text-slate-500">{t('其他写法')}：<span lang="ja">{data.detail.aliases.join(' / ')}</span></p>}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3"><TermStudyActions term={{kind: data.filters.kind === 'connective' ? 'word' : data.filters.kind, label: data.detail.label, reading: data.detail.reading, pos: data.detail.pos, meaning: data.detail.definition.meaning, usage: data.detail.definition.usage,example:cardExample(data.detail),referenceLevels:data.detail.referenceLevels}} /><TermFeedback term={{kind: data.filters.kind === 'connective' ? 'word' : data.filters.kind, label: data.detail.label, reading: data.detail.reading, pos: data.detail.pos}} revision={data.revision} /></div>
      <div className="mt-4 rounded-xl bg-slate-50 p-3"><DefinitionText definition={data.detail.definition} full /></div><TermProvenance detail={data.detail} />
      <p className="mt-3 text-sm leading-6 text-slate-500">{t('出现 {0} 次 · 覆盖 {1} 题 · {2} 个场次', { 0: data.detail.occurrences, 1: data.detail.questions, 2: data.detail.papers })}</p>
      <p className="mt-2 text-xs leading-5 text-slate-500">{t('显示当前筛选范围内的全部出处，可按试卷筛选或翻页。')}</p><p className="mt-1 text-xs leading-5 text-slate-500">{t('高亮按词条写法及已识别活用匹配，具体词义请结合上下文判断。')}</p>
      <div className="mt-4 flex justify-end"><FrequencyDisplaySettings><label className="block text-xs font-semibold text-slate-600">{t('出处试卷')}<select aria-label={t('出处试卷')} value={examplePaper} onChange={event => { setExamplePaper(event.target.value); setExamplePage(1); dialog.current?.scrollTo(0, 0); }} className={selectClass}><option value="all">{t('全部试卷')}</option>{data.detail.sourcePapers.map(paper => <option key={paper.id} value={paper.id}>{paper.level} · {periodLabel(paper.period, t)} · {t(paper.source === 'imported' ? '用户提供题库' : '原创模拟题库')} · {paper.questions} {t('题')}</option>)}</select></label></FrequencyDisplaySettings></div>
      <ul data-page-results tabIndex={-1} className="mt-4 scroll-mt-4 space-y-2 outline-none">{data.detail.examples.map(example => {
        const subtype = metadata.subtypes.find(item => item.id === example.subtype);
        const label = `${example.level} · ${periodLabel(example.period, t)} · ${t(categories.find(([key]) => key === example.category)?.[1] ?? example.category)}`;
        const href = `/practice?${new URLSearchParams({ source: example.source, level: example.level, year: example.period, type: example.category, mode: 'practice', question: example.id })}`;
        return <li key={example.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-sm font-semibold">{label}</p><p className="mt-1 text-xs leading-5 text-slate-500">{subtype && subtypeLabel(subtype, t)}{example.number !== null && ` · ${t(example.source === 'original' ? '题目 {0}' : '原题号 {0}', { 0: example.number })}`}</p><p className="mt-2 text-xs text-indigo-600">{t('出现位置')}：{example.fields.map(field => t(({ passage: '文章', prompt: '题干', options: '选项', transcript: '听力原文' } as Record<string, string>)[field] ?? field)).join(' · ')}</p>{example.preview?.excerpts?.map((excerpt,index)=><SourceExcerpt key={index} excerpt={excerpt} expanded={display.examplesExpanded}/>)}{example.preview && !example.preview.excerpts?.length && <p className="mt-2 text-xs leading-6 text-slate-500">{t('未定位到可靠的原文片段，请展开题目核对。')}</p>}{example.preview && <details key={String(display.previewsExpanded)} open={display.previewsExpanded} className="mt-2 text-sm"><summary data-feature="frequency.source" className="cursor-pointer text-slate-600">{t('预览题目')}</summary><div className="mt-2 space-y-2 rounded-lg bg-white p-3 text-xs leading-6" lang="ja"><p className="whitespace-pre-line">{example.preview.prompt}</p>{example.preview.passage && <p className="whitespace-pre-line text-slate-500">{example.preview.passage}</p>}<ol className="list-inside list-decimal space-y-1">{example.preview.options.map((option, index) => <li key={index}>{option}</li>)}</ol></div></details>}{example.available ? <Link href={href} target="_blank" rel="noopener noreferrer" prefetch={false} className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-indigo-600 hover:underline">{t('查看题目')} <ExternalLinkIcon /></Link> : <p className="mt-2 text-xs text-slate-500">{t('该题资源暂不完整，仅参与文本统计。')}</p>}</li>;
      })}</ul>
      <Pagination
        label="出处分页"
        page={data.detail.examplePage}
        pageCount={Math.max(1, Math.ceil(data.detail.exampleTotal / data.detail.exampleSize))}
        summarySuffix={`${data.detail.exampleTotal} ${t('题')}`}
        onPageChange={goToExamplePage}
        className="mt-4"
      />
      <p className="mt-4 text-xs leading-6 text-slate-500">{t('词条可能出现在文章、题干或选项中，不表示它就是该题考点。')}</p>
    </> : <p className="mt-5 text-sm text-slate-500">{t(entry ? '该词条已更新或不在题库中，收藏中的释义仍保留。' : '当前筛选下没有这个词条。')}</p>}
  </dialog>;
}

export default function FrequencyBrowser({ metadata }: { metadata: FrequencyMetadata }) {
  const { t, locale } = useI18n();
  const ranking = useRef<HTMLElement>(null);
  const searchParams = useSearchParams();
  const input = searchParams.toString();
  const parsed = useMemo(() => {
    try { return { filters: parseFrequencyFilters(new URLSearchParams(input), metadata), error: '' }; }
    catch (error) { return { filters: defaultFrequencyFilters, error: error instanceof Error ? error.message : '统计筛选条件无效。' }; }
  }, [input, metadata]);
  const { filters } = parsed;
  const query = queryString(filters);
  const sort = frequencySort(filters.order);
  const metricLabels = {occurrences: '出现次数', questions: '覆盖题目', papers: '覆盖场次', label: '五十音顺序'};
  const columns = ['rank', sort.metric, ...(['label', 'definition', 'occurrences', 'questions', 'papers'] as const).filter(key => key !== sort.metric)];
  const columnLabels: Record<string, string> = {...metricLabels, rank: '排名', definition: '中文释义／用法', label: '词条'};
  const [retry, setRetry] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pdfOptionsOpen, setPdfOptionsOpen] = useState(false);
  const [pdfOptions, setPdfOptions] = useState<FrequencyPdfOptions>(defaultFrequencyPdfOptions);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | 'anki' | 'words' | null>(null);
  const [exportMessage, setExportMessage] = useState('');
  const [exportError, setExportError] = useState(false);
  const [selected, setSelected] = useState<{ query: string; id?: number; entry?: string } | null>(() => {const key=searchParams.get('entry'),term=parseTermStudyKey(key);return term&&key?{query:new URLSearchParams({kind:term.kind}).toString(),entry:key}:null;});
  const { data, error, loading } = useFrequencyRequest(query, `${query}:${retry}`, metadata.revision);
  const changeFilters = (params: string, push: boolean) => {
    const path = window.location.pathname;
    window.history[push ? 'pushState' : 'replaceState'](null, '', params ? path + '?' + params : path);
  };
  const update = (patch: Partial<FrequencyFilters>, push = false) => {
    const next = { ...filters, ...patch, page: patch.page ?? 1 };
    if (next.exclusive !== 'all') {
      const limit = Number(next.exclusive.slice(1));
      if (next.level !== 'all' && Number(next.level.slice(1)) > limit) next.level = 'all';
      const subtype = metadata.subtypes.find(item => item.id === next.subtype);
      if (subtype?.levels && !subtype.levels.some(level => Number(level.slice(1)) <= limit)) next.subtype = 'all';
    }
    if (patch.source === 'original') next.grade = 'all';
    if (patch.grade && patch.grade !== 'all') { next.source = 'imported'; next.exclusive = 'all'; }
    const params = queryString(next);
    changeFilters(params, push);
  };
  const goToPage = usePaginationScroll(ranking, data?.filters.page, page => update({ page }, true));
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim() }, true);
  }
  async function exportResults(format: 'xlsx' | 'pdf' | 'anki' | 'words') {
    if (exporting) return;
    setExporting(format); setExportMessage(''); setExportError(false);
    try {
      const params = new URLSearchParams(query); params.set('format', format); params.set('locale', locale);
      if (format === 'pdf') {
        params.set('pdfLayout', pdfOptions.layout); params.set('pdfPaper', pdfOptions.paper);
        params.set('pdfOrientation', pdfOptions.orientation); params.set('pdfFontSize', String(pdfOptions.fontSize));
        params.set('pdfFields', pdfOptions.fields.join(','));
      }
      const response = await fetch(`/api/frequency/export?${params}`, { signal: AbortSignal.timeout(120000) });
      if (!response.ok) { const body = await response.json(); throw new Error(body.error ?? '导出失败，请重试。'); }
      const blob = await response.blob();
      const href = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = href; link.download = `jlpt-frequency-${filters.kind}.${format==='anki'?'tsv':format==='words'?'txt':format}`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
      setExportMessage(format==='words'?'纯文本词表已导出，MOJi 直接导入兼容性仍待确认。':'导出成功，文件已开始下载。');
      if (format === 'pdf') setPdfOptionsOpen(false);
    } catch (error) { setExportError(true); setExportMessage(error instanceof Error && error.name !== 'TimeoutError' ? error.message : '导出失败，请重试。'); }
    finally { setExporting(null); }
  }
  const reset = () => {
    const params = queryString({ ...defaultFrequencyFilters, kind: filters.kind });
    changeFilters(params, true);
  };
  const page = data?.filters.page ?? filters.page;
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / filters.size));
  const levels = metadata.levels.filter(level => filters.exclusive === 'all' || Number(level.slice(1)) <= Number(filters.exclusive.slice(1)));
  const selectedLevels = filters.level === 'all' ? levels : [filters.level];
  const subtypes = metadata.subtypes.filter(item => (filters.category === 'all' || item.category === filters.category) && (!item.levels || item.levels.some(level => selectedLevels.includes(level))));
  const stats = [['纳入题目', data?.questionCount], ['覆盖场次', data?.paperCount], ['匹配词条', data?.total], ['出现总次数', data?.totalOccurrences]] as const;
  const mainError = parsed.error || error;
  const activeFilters = (['source', 'level', 'grade', 'exclusive', 'period', 'category', 'subtype', 'field', 'pos', 'order', 'min', 'max'] as const).filter(key => filters[key] !== defaultFrequencyFilters[key]).length;
  return <main className="min-h-screen bg-slate-50 px-4 py-5 text-slate-900 sm:px-8 sm:py-8"><div className="mx-auto max-w-6xl space-y-5">
    <div className="flex items-center justify-between gap-2"><Link href="/" className="inline-flex min-h-10 items-center text-sm font-semibold text-indigo-600">{t('← 首页')}</Link><div className="flex items-center gap-2"><TermStudyCollection onSelect={term => setSelected({query: new URLSearchParams({kind: term.kind}).toString(), entry: termStudyKey(term)})} /></div></div>
    <header><div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2"><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('题库词频统计')}</h1><p className="pb-0.5 text-xs text-slate-500">{t('从题库正文看高频词与表达')}</p></div></header>
    <section aria-label={t('统计筛选')} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div role="group" aria-label={t('统计内容')} className="grid grid-cols-3 gap-1 rounded-xl bg-slate-50 p-1">{kindLabels.map(([kind, label]) => <button data-feature={`frequency.${kind}`} type="button" key={kind} aria-pressed={filters.kind === kind} onClick={() => update({ kind, pos: kind === 'word' ? filters.pos : 'all' })} className={`min-h-11 rounded-lg px-2 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${filters.kind === kind ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:bg-white'}`}>{t(label)}</button>)}</div>
      <div className="mt-4 flex items-start gap-2"><form onSubmit={search} role="search" className="flex min-w-0 flex-1 items-center gap-2"><label className="block min-w-0 flex-1"><span className="sr-only">{t('搜索词条或读音')}</span><input key={filters.q} type="search" name="q" defaultValue={filters.q} maxLength={80} placeholder={t('搜索词条或读音')} className={`${fieldClass} h-11`} /></label><button data-feature="frequency.search" type="submit" className={`${buttonClass} h-11 shrink-0 border-indigo-200 text-indigo-600`}>{t('搜索')}</button></form><FilterPresets query={queryString({...filters,page:1})} onApply={value=>{try{const next=parseFrequencyFilters(new URLSearchParams(value),metadata);setSelected(null);const params=queryString({...next,page:1});changeFilters(params, true);return null;}catch{return '此方案的筛选条件已变化，请更新方案。';}}}/></div>
      <div className="mt-3 flex items-center justify-between gap-3 lg:hidden"><button data-feature="frequency.filter" type="button" aria-expanded={filtersOpen} aria-controls="frequency-filter-controls" onClick={() => setFiltersOpen(value => !value)} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-indigo-600"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><path d="M4 7h7m5 0h4M4 17h2m5 0h9"/><circle cx="13.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/></svg>{t('筛选与排序')}{activeFilters > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs tabular-nums">{activeFilters}</span>}<span aria-hidden="true" className="text-xs">{filtersOpen ? '▴' : '▾'}</span></button><button data-feature="frequency.reset" type="button" onClick={reset} className="min-h-10 px-2 text-xs font-semibold text-slate-500">{t('重置筛选')}</button></div>
      <div id="frequency-filter-controls" className={`${filtersOpen ? '' : 'hidden'} mt-3 grid-cols-2 gap-x-3 gap-y-4 ${filtersOpen ? 'grid' : ''} lg:mt-4 lg:grid lg:grid-cols-4`}>
        <label className="text-xs font-semibold text-slate-600">{t('题库来源')}<select aria-label={t('题库来源')} value={filters.source} onChange={event => update({ source: event.target.value })} className={selectClass}><option value="all">{t('全部题库')}</option><option value="imported">{t('用户提供题库')}</option><option value="original">{t('原创模拟题库')}</option></select></label>
        <label className="text-xs font-semibold text-slate-600">{t('试卷等级')}<select aria-label={t('试卷等级')} value={filters.level} onChange={event => update({ level: event.target.value, subtype: 'all' })} className={selectClass}><option value="all">{t(filters.exclusive === 'all' ? '全部等级' : '范围内全部等级')}</option>{levels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('词条参考等级')}<select aria-label={t('词条参考等级')} value={filters.grade} onChange={event => update({grade: event.target.value})} className={`${selectClass} disabled:opacity-40`}><option value="all">{t('全部参考等级')}</option><option value="ungraded">{t('未分级')}</option>{['N1', 'N2', 'N3', 'N4', 'N5'].map(grade => <option key={grade} value={grade}>{grade} · {t('真题词条（参考分级）')}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('等级独有范围')}<select aria-label={t('等级独有范围')} aria-describedby={filters.exclusive === 'all' ? undefined : 'frequency-exclusive-note'} value={filters.exclusive} onChange={event => update({ exclusive: event.target.value })} className={selectClass}>{frequencyLevelScopes.map(scope => <option key={scope} value={scope}>{t(levelScopeLabels[scope])}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('题目类型')}<select aria-label={t('题目类型')} value={filters.category} onChange={event => update({ category: event.target.value, subtype: 'all' })} className={selectClass}><option value="all">{t('全部题型')}</option>{categories.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('子题型')}<select aria-label={t('子题型')} value={filters.subtype} onChange={event => update({ subtype: event.target.value })} className={selectClass}><option value="all">{t('全部子题型')}</option>{categories.filter(([category]) => subtypes.some(item => item.category === category)).map(([category, label]) => <optgroup key={category} label={t(label)}>{subtypes.filter(item => item.category === category).map(item => <option key={item.id} value={item.id}>{subtypeLabel(item, t)}</option>)}</optgroup>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('场次／版本')}<select aria-label={t('场次／版本')} value={filters.period} onChange={event => update({ period: event.target.value })} className={selectClass}><option value="all">{t('全部场次')}</option>{metadata.periods.map(period => <option key={period} value={period}>{periodLabel(period, t)}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('文本范围')}<select aria-label={t('文本范围')} value={filters.field} onChange={event => update({ field: event.target.value })} className={selectClass}>{[['all', '全部题文'], ['passage', '文章'], ['prompt', '题干'], ['options', '选项'], ['transcript', '听力原文']].map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-600">{t('排序方式')}<select aria-label={t('排序方式')} value={filters.order} onChange={event => update({ order: event.target.value })} className={selectClass}>{[['occurrences', '出现次数（多到少）'], ['occurrences-asc', '出现次数（少到多）'], ['questions', '覆盖题目（多到少）'], ['questions-asc', '覆盖题目（少到多）'], ['papers', '覆盖场次（多到少）'], ['papers-asc', '覆盖场次（少到多）'], ['alphabetical', '五十音顺序'], ['alphabetical-desc', '五十音倒序']].map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
        <div className="flex items-end"><button data-feature="frequency.reset" onClick={reset} type="button" className={`${buttonClass} w-full px-2 text-xs text-slate-500`}>{t('重置筛选')}</button></div>
      </div>
      {filters.exclusive !== 'all' && <div id="frequency-exclusive-note" className="mt-4 rounded-xl bg-indigo-50 p-3 text-xs leading-6 text-indigo-700"><p className="font-semibold">{t(levelScopeLabels[filters.exclusive])}</p><p>{t('低等级对照使用全部题库、场次、题型和文本；这是题库差集，不是官方词汇分级。')}</p></div>}
      <details className={`${filtersOpen ? '' : 'hidden'} mt-4 border-t border-slate-100 pt-3 lg:block`}><summary data-feature="frequency.filter" className="cursor-pointer text-xs font-semibold text-slate-500">{t('更多筛选')}</summary><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"><label className="text-xs font-semibold text-slate-600">{t('词性')}<select aria-label={t('词性')} value={filters.pos} disabled={filters.kind !== 'word'} onChange={event => update({ pos: event.target.value })} className={`${selectClass} disabled:opacity-40`}><option value="all">{t('全部词性')}</option>{['名词', '动词', '形容词', '副词', '连体词', '接续词', '复合词', '片假名词', '拟声拟态词'].map(pos => <option key={pos} value={pos}>{t(pos)}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">{t('最少出现次数')}<input aria-label={t('最少出现次数')} type="number" min={1} max={filters.max || 100000} defaultValue={filters.min} key={`min:${filters.min}:${filters.max}`} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} onBlur={event => { const value = Number(event.target.value); if (Number.isSafeInteger(value) && value >= 1 && value <= (filters.max || 100000)) update({ min: value }); else event.target.value = String(filters.min); }} className={selectClass} /></label><label className="text-xs font-semibold text-slate-600">{t('最多出现次数')}<input aria-label={t('最多出现次数')} type="number" min={filters.min} max={100000} placeholder={t('不限')} defaultValue={filters.max || ''} key={`max:${filters.min}:${filters.max}`} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} onBlur={event => { const value = Number(event.target.value); if (!event.target.value.trim()) update({ max: 0 }); else if (Number.isSafeInteger(value) && value >= filters.min && value <= 100000) update({ max: value }); else event.target.value = filters.max ? String(filters.max) : ''; }} className={selectClass} /></label><label className="text-xs font-semibold text-slate-600">{t('每页条数')}<select aria-label={t('每页条数')} value={filters.size} onChange={event => update({ size: Number(event.target.value) })} className={selectClass}>{[30, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></label></div></details>
    </section>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-live="polite" aria-busy={loading}>{stats.map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-4 py-3"><p className="text-xs text-slate-500">{t(label)}</p><p className="mt-1 text-xl font-bold tabular-nums">{loading || value === undefined ? '—' : value.toLocaleString()}</p></div>)}</div>
    <section ref={ranking} aria-labelledby="frequency-ranking-title" aria-busy={loading} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 p-4 sm:px-6">{filters.kind === 'idiom' && <p className="mb-3 text-xs leading-6 text-slate-500">{t('包含惯用句、定型表达及常用搭配；按完整表达和活用匹配，不跨句或拼接选项，具体含义结合原题判断。')}</p>}<div className="flex flex-wrap items-center justify-between gap-3"><h2 id="frequency-ranking-title" className="font-bold">{t(kindLabels.find(([kind]) => kind === filters.kind)![1])} · {t('出现频率排名')}</h2><div className="flex flex-wrap items-center gap-2"><button data-feature="frequency.sort" type="button" aria-label={t('切换{0}排序', {0: t(metricLabels[sort.metric])})} onClick={() => update({order: sort.next})} className={textActionClass}><span>{t(metricLabels[sort.metric])}</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="block h-3.5 w-3.5 shrink-0">{sort.ascending ? <path d="M12 19V5m-6 6 6-6 6 6" /> : <path d="M12 5v14m-6-6 6 6 6-6" />}</svg></button><FloatingSettings title={t('导出')} triggerClassName={textActionClass} trigger={<><span>{exporting ? t('正在导出……') : t('导出')}</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="block h-3.5 w-3.5 shrink-0"><path d="m6 9 6 6 6-6" /></svg></>}><div className="mt-4 space-y-2">{(['xlsx', 'pdf', 'anki', 'words'] as const).map(format => <button data-feature={`frequency.${format}`} type="button" key={format} disabled={loading || Boolean(parsed.error) || Boolean(exporting) || !data} onClick={event => { event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover(); if (format === 'pdf') { setExportError(false); setExportMessage(''); setPdfOptionsOpen(true); } else void exportResults(format); }} aria-label={t(format==='xlsx'?'导出 Excel':format==='pdf'?'导出 PDF':format==='anki'?'导出 Anki':'导出 MOJi 词表')} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl px-3 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40"><span><span className="block text-sm font-semibold text-slate-900">{({xlsx:'Excel',pdf:'PDF',anki:'Anki · TSV',words:'MOJi · TXT'})[format]}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{t(({xlsx:'表格，便于筛选整理',pdf:'文档，便于打印复习',anki:'记忆卡片，包含释义、用法与出处链接',words:'一词一行，导入规范仍待确认'})[format])}</span></span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="block h-4 w-4 shrink-0 text-indigo-600"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4" /></svg></button>)}</div></FloatingSettings></div></div><p className="mt-2 text-xs leading-5 text-slate-500">{t('同篇文章与共用听力原文去重，点击词条查看出处。')}</p><p className="mt-1 text-xs leading-5 text-slate-500">{t('参考等级含公开词表及复核补充；标注“估级”的为站内学习估级。均非官方等级，试卷等级可独立选择。')}</p><p className="mt-1 text-xs text-slate-500">{t('导出包含当前筛选的全部排名结果，不限当前页。')}</p>{exportMessage && <p role={exportError ? 'alert' : 'status'} className={`mt-2 text-xs ${exportError ? 'text-rose-700' : 'text-indigo-600'}`}>{t(exportMessage)}</p>}</div>
      {mainError ? <div role="alert" className="p-6"><p className="text-sm text-rose-700">{t(mainError)}</p><div className="mt-3 flex gap-2"><button onClick={() => setRetry(value => value + 1)} className={buttonClass}>{t('重试')}</button><button data-feature="frequency.reset" onClick={reset} className={buttonClass}>{t('重置筛选')}</button></div></div> : loading ? <div className="p-5"><LoadingSkeleton label="正在加载词频统计……" /></div> : data?.rows.length ? <>
        <ul data-page-results tabIndex={-1} className="scroll-mt-4 divide-y divide-slate-100 outline-none sm:hidden">{data.rows.map(row => <li key={row.id} className="flex items-start gap-3 px-4 py-4"><span aria-label={t('排名 {0}', {0: row.rank})} className="w-7 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-indigo-600">{row.rank}</span><div className="min-w-0 flex-1"><TermLabel row={row} onSelect={() => setSelected({query, id: row.id})} /><DefinitionText definition={row.definition} /><p className="mt-2 text-xs leading-5 text-slate-500">{t('出现 {0} 次 · 覆盖 {1} 题 · {2} 个场次', {0: row.occurrences, 1: row.questions, 2: row.papers})}</p></div>{sort.metric !== 'label' && <div className="shrink-0 text-right"><p className="font-bold tabular-nums text-indigo-600">{row[sort.metric].toLocaleString()}</p><p className="mt-1 text-[10px] text-slate-500">{t(metricLabels[sort.metric])}</p></div>}</li>)}</ul>
        <table className="hidden w-full text-left text-sm sm:table"><caption className="sr-only">{t('出现频率排名')}</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr>{columns.map(key => <th key={key} aria-sort={key === sort.metric ? (sort.ascending ? 'ascending' : 'descending') : undefined} className="px-4 py-3 font-semibold first:text-indigo-600">{t(columnLabels[key])}</th>)}</tr></thead><tbody data-page-results tabIndex={-1} className="scroll-mt-4 outline-none">{data.rows.map(row => <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50">{columns.map(key => <td key={key} className={`px-4 py-3 ${key === 'definition' ? 'min-w-40 max-w-xs align-top' : ''} ${key === sort.metric ? 'font-bold text-indigo-600' : 'text-slate-600'} tabular-nums`}>{key === 'label' ? <TermLabel row={row} onSelect={() => setSelected({query, id: row.id})} /> : key === 'definition' ? <DefinitionText definition={row.definition} /> : row[key as 'rank' | 'occurrences' | 'questions' | 'papers'].toLocaleString()}</td>)}</tr>)}</tbody></table>
      </> : <div className="px-5 py-12 text-center"><p className="font-semibold">{t('没有符合条件的词条')}</p><p className="mt-2 text-sm text-slate-500">{t('试试减少筛选条件，或更换文本范围。')}</p></div>}
      {!mainError && !loading && Boolean(data?.total) && <Pagination label="词频列表分页" page={page} pageCount={pages} onPageChange={goToPage} className="border-t border-slate-100 p-4" />}
    </section>
    <details className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-6 text-slate-500 sm:p-6"><summary className="cursor-pointer font-semibold text-slate-700">{t('统计口径与范围')}</summary><div className="mt-3 space-y-2"><p>{t('统计当前题库中的 {0} 道题，包括资源暂不完整但有文字的题目。', { 0: metadata.summary.questions })}</p><p>{t('题文包含文章、题干、所有选项、可识别的日文听力原文，以及经 OCR 校对入库的图片文字；不含题型说明、中文解析，也不识别 MP3。')}</p><p>{t('同场次、同等级、同题型的共享文章或同一原文只统计一次；覆盖题目数包含该文章对应的小题。场次按题库来源、等级和年月区分。')}</p><p>{t('复合词仅收录可核对的构词组合；词条与组成词分别统计，不能相加当作原文总词数。')}</p><p>{t('片假名词按词条本身的片假名写法筛选，保留原词性。')}</p><p>{t('拟声拟态词按核对词表筛选，包含常见叠词副词，保留原词性。')}</p><p>{t('单词使用日语分词，合并动词等活用形式，排除助词、助动词、数字及常见停用词。')}</p><p>{t('语法表达按常见固定表达与活用变体匹配，同类重叠取最长；接续表达结合规则与词性识别，可能存在歧义或漏计。文本出现频率不等于真实考查频率。')}</p><p>{t('听力中 {0}/{1} 道题可提取日文原文；其余仅统计已有题干与选项。', { 0: metadata.summary.transcripts, 1: metadata.summary.listeningQuestions })}</p><p>{t('选项中可能包含干扰项；语法排序题不拼接选项推断完整句子。')}</p></div></details>
    {metadata.referenceSupplementSource && <p className="px-1 text-xs leading-6 text-slate-500">{t('补充分级经整词及读音核对；“估级”为站内复核，不按试卷等级或组成词推断。复合词保留原词性，依据构词关系筛选。')} <a href={metadata.referenceSupplementSource.url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">{t('补充来源与复核说明')}</a></p>}
    <p className="px-1 text-xs leading-6 text-slate-500">{t('词条参考等级：Jonathan Waller／Tanos，由 Stephen Kraus 整理，CC BY-SA 4.0；非官方分级，不代表每场考试的考查范围。')} <a href="https://github.com/stephenmk/yomitan-jlpt-vocab" target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">{t('分级来源')}</a></p>
    <p className="px-1 text-xs leading-6 text-slate-500">{t('语法参考等级：Japanese Language Data，Justin Kindrix 等整理，CC BY-SA 4.0，社区草稿、非官方分级；惯用句仅匹配整条表达，未收录的保持未分级。')} <a href="https://github.com/jkindrix/japanese-language-data" target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">{t('分级来源')}</a></p>
    <p className="px-1 text-xs leading-6 text-slate-500">{t('中文词典来源：中文维基词典贡献者，经 Wiktextract／Kaikki.org、Nichū 整理，CC BY-SA 4.0。语法用法为站内学习说明。未覆盖的词条标注“释义待补充”。')} <a href="https://github.com/Linkyyy/new-jlpt-pratice/tree/main/src/data/frequency-dictionary" target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">{t('数据来源与许可')}</a></p><footer className="pb-3 text-center text-xs text-slate-500"><Link href="/" className="inline-flex min-h-9 items-center hover:text-indigo-600">JLPT Practice · {t('返回刷题网站')}</Link></footer>
  </div>{pdfOptionsOpen && <FrequencyPdfOptionsDialog options={pdfOptions} onChange={setPdfOptions} onClose={() => setPdfOptionsOpen(false)} onExport={() => { void exportResults('pdf'); }} busy={Boolean(exporting)} error={exportError ? exportMessage : undefined} />}{selected && (selected.entry || selected.query === query) && <FrequencyDetail key={`${selected.query}:${selected.entry ?? selected.id}`} query={selected.query} id={selected.id} entry={selected.entry} metadata={metadata} onClose={() => setSelected(null)} />}</main>;
}
