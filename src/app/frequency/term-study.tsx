"use client";
import { useId, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import {useTermStudy,updateTermStudy,rateTermStudy,batchTermStudy,saveTermGroup,deleteTermGroup,type TermStudyInput} from '@/lib/term-study-store';
import FloatingSettings from '@/components/floating-settings';
import CountedTab from '@/components/counted-tab';
import Pagination from '@/components/pagination';
import { usePaginationScroll } from '@/components/use-pagination-scroll';
import {createAnkiText,createWordListText,createTermCsv,downloadTermBlob,downloadTermText} from '@/lib/term-card-export';
import {termStudyKey,type ReviewRating,type TermIdentity,type TermStudyEntry} from '@/lib/term-study-data';
import ActionLabel, {actionButtonClass} from '@/components/action-label';
import FrequencyDisplaySettings from './frequency-display-settings';
import {defaultFrequencyDisplay,useUserPreferences} from '@/lib/user-preferences';

const button = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-lg px-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-40';
const reviewStates = ['all','pending','mastered'] as const;
const filterField = 'mt-2 min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900';
function Star({filled}: {filled: boolean}) { return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" /></svg>; }
export function TermStudyActions({term}: {term: TermStudyInput & {meaning: string; usage: string}}) {
  const {t} = useI18n(), snapshot = useTermStudy(), [message, setMessage] = useState('');
  const entry = snapshot.data.entries.find(e => e.key === termStudyKey(term));
  function act(action: 'save' | 'remove' | 'pending' | 'mastered') { const result = updateTermStudy(term, action); setMessage(result.ok ? '' : result.error ?? '保存失败，请检查浏览器存储权限或空间。原收藏未修改。'); }
  return <div className="min-w-0"><div className="flex flex-wrap items-center gap-1"><button type="button" aria-label={t(entry ? '取消词条收藏' : '收藏词条')} title={t(entry ? '取消词条收藏' : '收藏词条')} aria-pressed={Boolean(entry)} disabled={!snapshot.ready || Boolean(snapshot.error)} onClick={() => act(entry ? 'remove' : 'save')} className={button}><Star filled={Boolean(entry)} /><span className="text-xs">{t(entry ? '已收藏' : '收藏词条')}</span></button>{entry && <button type="button" onClick={() => act(entry.status === 'mastered' ? 'pending' : 'mastered')} className={`${button} text-xs`}>{t(entry.status === 'mastered' ? '已掌握' : '待复习')}</button>}</div>{(message || snapshot.error) && <p role="alert" className="mt-1 text-xs leading-5 text-rose-700">{t(message || snapshot.error!)}</p>}</div>;
}

export default function TermStudyCollection({onSelect}: {onSelect: (term: TermIdentity) => void}) {
  const {t,locale}=useI18n(),id=useId(),dialog=useRef<HTMLDialogElement>(null),snapshot=useTermStudy();
  const [status,setStatus]=useState<'all'|'pending'|'mastered'>('all'),[kind,setKind]=useState('all'),[search,setSearch]=useState(''),[group,setGroup]=useState('all'),[sort,setSort]=useState('recent'),[page,setPage]=useState(1);
  const [session,setSession]=useState<TermStudyEntry[]|null>(null),[index,setIndex]=useState(0),[revealed,setRevealed]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [selecting,setSelecting]=useState(false),[selected,setSelected]=useState<string[]>([]),[destination,setDestination]=useState('default');
  const [groupName,setGroupName]=useState(''),[editingGroup,setEditingGroup]=useState('');
  const preferences=useUserPreferences(),display=preferences.data.frequency??defaultFrequencyDisplay;
  const [exporting,setExporting]=useState(false);
  const groups=(snapshot.data.groups??[]).filter(g=>!g.deleted),counts={all:snapshot.data.entries.length,pending:snapshot.data.entries.filter(e=>e.status==='pending').length,mastered:snapshot.data.entries.filter(e=>e.status==='mastered').length};
  const entries=snapshot.data.entries.filter(e=>(status==='all'||e.status===status)&&(kind==='all'||e.kind===kind)&&(group==='all'||(e.groupIds??['default']).includes(group))&&`${e.label}\n${e.reading}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b)=>sort==='recent'?b.savedAt-a.savedAt:a.reading.localeCompare(b.reading,'ja'));
  const pages=Math.max(1,Math.ceil(entries.length/20)),currentPage=Math.min(page,pages),current=session?.[index],visibleKeys=new Set(entries.map(e=>e.key)),selectedSet=new Set(selected.filter(key=>visibleKeys.has(key))),chosen=entries.filter(e=>selectedSet.has(e.key));
  const goToPage = usePaginationScroll(dialog, currentPage, setPage);
  function result(value:{ok:boolean;error?:string},success=''){setError(value.ok?'':value.error??'保存失败，请检查浏览器存储权限或空间。原收藏未修改。');setNotice(value.ok?success:'');return value.ok;}
  function filters(){setPage(1);setSelected([]);}
  function review(rating:ReviewRating){if(current&&result(rateTermStudy(current.key,rating))){setIndex(v=>v+1);setRevealed(false);}}
  function batch(action:'remove'|'pending'|'mastered'|'move'|'add-group'){
    if(!chosen.length)return;if(action==='remove'&&!window.confirm(t('确定取消收藏选中的 {0} 个词条？',{0:chosen.length})))return;
    if(result(batchTermStudy(chosen.map(e=>e.key),action,destination),'批量整理已完成。')){setSelected([]);}
  }
  async function exportCards(format:'anki'|'words'|'csv'|'pdf'){
    const cards=chosen.length?chosen:entries;if(!cards.length||exporting)return;
    setExporting(true);setError('');setNotice('');
    try {
      if(format==='pdf'){
        const response=await fetch('/api/frequency/export?'+new URLSearchParams({format:'pdf',locale}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,entries:cards.map(entry=>({...entry,groupIds:['default']}))}),signal:AbortSignal.timeout(60000)});
        if(!response.ok){const body=await response.json();throw Error(body.error??'导出失败，请重试。');}
        downloadTermBlob(await response.blob(),'jlpt-saved-terms.pdf');
      }else if(format==='csv')downloadTermBlob(new Blob([createTermCsv(cards,window.location.origin,locale)],{type:'text/csv;charset=utf-8'}),'jlpt-saved-terms.csv');
      else downloadTermText(format==='anki'?createAnkiText(cards,window.location.origin):createWordListText(cards),format==='anki'?'jlpt-saved-anki.tsv':'jlpt-moji-word-list.txt');
      setNotice(format==='words'?'纯文本词表已导出，MOJi 直接导入兼容性仍待确认。':'导出成功，文件已开始下载。');
    }catch(error){setError(error instanceof Error&&error.name!=='TimeoutError'?error.message:'导出失败，请重试。');}finally{setExporting(false);}
  }
  return <>
    <button type="button" onClick={()=>{setSession(null);setError('');setNotice('');setSelected([]);dialog.current?.showModal();}} aria-label={t('词条收藏与复习')} title={t('词条收藏与复习')} className={`${actionButtonClass} relative`}><ActionLabel icon="favorites">{t('词条收藏与复习')}</ActionLabel>{snapshot.ready&&counts.all>0&&<span aria-hidden="true" className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border-2 border-white bg-indigo-50 px-1 text-[10px] leading-none tabular-nums text-indigo-600">{counts.all>99?'99+':counts.all}</span>}<span className="sr-only">{t('共 {0} 个词条',{0:counts.all})}</span></button>
    <dialog ref={dialog} aria-labelledby={`${id}-title`} className="mobile-drawer fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-900/40 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 id={`${id}-title`} className="text-lg font-bold">{t('词条收藏与复习')}</h2><button type="button" onClick={()=>dialog.current?.close()} aria-label={t('关闭词条清单')} className="settings-toggle">✕</button></div>
      {(error||snapshot.error)&&<p role="alert" className="mt-3 text-sm text-rose-700">{t(error||snapshot.error!)}</p>}{notice&&<p role="status" className="mt-3 text-xs text-indigo-600">{t(notice)}</p>}
      {session?current?<div className="mt-5"><div className="flex items-center justify-between text-xs text-slate-500"><span>{t('词条复习')} · {index+1} / {session.length}</span><button type="button" className={button} onClick={()=>setSession(null)}>{t('返回清单')}</button></div><article className="mt-4 rounded-2xl bg-slate-50 p-5"><h3 className="break-words text-2xl font-bold" lang="ja">{current.label}</h3><p className="mt-2 text-sm text-slate-500">{current.reading} · {t(current.pos)}</p>{revealed?<div className="mt-5 space-y-3 whitespace-pre-line text-sm leading-7"><p>{current.meaning||t('释义待补充')}</p>{current.usage&&<p>{current.usage}</p>}{current.example&&<details key={String(display.examplesExpanded)} open={display.examplesExpanded} className="border-l-2 border-indigo-300 pl-3"><summary className="cursor-pointer text-xs text-slate-500">{t('原题例句')}</summary><blockquote lang="ja">{current.example.text}</blockquote></details>}</div>:<button type="button" className={`${button} mt-5 bg-white`} onClick={()=>setRevealed(true)}>{t('显示释义')}</button>}<button type="button" className={`${button} mt-4`} onClick={()=>onSelect(current)}>{t('查看词条与原题')}</button></article><div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{(['again','hard','good','easy'] as const).map(rating=><button type="button" key={rating} disabled={!revealed} onClick={()=>review(rating)} className={`${button} flex-col gap-0 border border-slate-200 py-2`}><span>{t(({again:'忘记',hard:'模糊',good:'记得',easy:'熟悉'})[rating])}</span></button>)}</div></div>:<div className="py-12 text-center"><p role="status" className="text-lg font-bold">{t('本轮复习完成')}</p><p className="mt-3 text-sm text-slate-500">{t('复习进度已保存。')}</p><button type="button" className={`${button} mt-5`} onClick={()=>setSession(null)}>{t('返回清单')}</button></div>:<>
        <div role="tablist" aria-label={t('词条复习状态')} className="mt-5 flex gap-1 overflow-x-auto rounded-xl bg-slate-50 p-1">
          {reviewStates.map((value, position) => <CountedTab key={value} role="tab" id={`${id}-tab-${value}`}
            label={t(({ all: '全部', pending: '待巩固', mastered: '已掌握' })[value])} count={counts[value]}
            aria-selected={status === value} aria-controls={`${id}-terms`} tabIndex={status === value ? 0 : -1}
            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (position + (event.key === 'ArrowRight' ? 1 : 2)) % 3;
              setStatus(reviewStates[next]);
              filters();
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]?.focus();
            }}
            onClick={() => { setStatus(value); filters(); }}
            className={`min-h-10 rounded-lg text-[11px] font-semibold sm:text-xs ${status === value ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`} />)}
        </div>
        <div className="mt-4 flex items-center gap-2" role="group" aria-label={t('词条搜索与筛选')}>
          <input aria-label={t('搜索收藏词条')} title={t('搜索词条或读音')} placeholder={t('搜索词条或读音')} value={search} onChange={event=>{setSearch(event.target.value);filters();}} className="min-h-11 w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"/>
          <FrequencyDisplaySettings compact><div className="space-y-3">

            <label className="block text-xs font-semibold text-slate-600">{t('收藏词条类型')}<select aria-label={t('收藏词条类型')} value={kind} onChange={event=>{setKind(event.target.value);filters();}} className={filterField}>{[['all','全部'],['word','单词'],['grammar','语法表达'],['idiom','惯用句']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label className="block text-xs font-semibold text-slate-600">{t('词条分组')}<select aria-label={t('词条分组')} value={group} onChange={event=>{setGroup(event.target.value);filters();}} className={filterField}><option value="all">{t('全部分组')}</option><option value="default">{t('未分组')}</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
            <label className="block text-xs font-semibold text-slate-600">{t('词条排序')}<select aria-label={t('词条排序')} value={sort} onChange={event=>{setSort(event.target.value);setPage(1);}} className={filterField}>{[['recent','最近收藏'],['label','五十音顺序']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>
          </div></FrequencyDisplaySettings>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1"><button type="button" disabled={!entries.length} onClick={()=>{setSession([...entries]);setIndex(0);setRevealed(false);setNotice('');}} className={button} aria-label={t('开始词条复习')}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="m8 5 11 7-11 7Z"/></svg>{t('开始复习')}</button><div className="flex items-center gap-1"><button type="button" aria-pressed={selecting} onClick={()=>{setSelecting(v=>!v);setSelected([]);}} className={`${button} text-xs`}>{t(selecting?'退出批量':'批量整理')}</button>
          <FloatingSettings title={t('词条分组设置')} triggerClassName={`${button} px-2`} trigger={<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--surface)"/><circle cx="15" cy="17" r="3" fill="var(--surface)"/></svg>}><div className="mt-3 space-y-3"><label className="block text-xs">{t('编辑分组')}<select aria-label={t('编辑分组')} value={editingGroup} onChange={event=>{setEditingGroup(event.target.value);setGroupName(groups.find(g=>g.id===event.target.value)?.name??'');}} className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="">{t('新建分组')}</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><form onSubmit={event=>{event.preventDefault();const value=saveTermGroup(groupName,editingGroup||undefined);if(result(value,'分组已保存。')){setGroupName('');setEditingGroup('');}}} className="space-y-2"><input aria-label={t('分组名称')} value={groupName} maxLength={40} onChange={event=>setGroupName(event.target.value)} placeholder={t('分组名称')} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"/><button type="submit" disabled={!groupName.trim()} className={`${button} w-full bg-indigo-50`}>{t(editingGroup?'重命名分组':'新建分组')}</button></form>{editingGroup&&<button type="button" className="min-h-10 text-xs text-rose-700" onClick={()=>{if(!window.confirm(t('删除分组会保留所有词条，确定继续？')))return;if(result(deleteTermGroup(editingGroup),'分组已删除，词条已保留。')){if(group===editingGroup)setGroup('all');if(destination===editingGroup)setDestination('default');setGroupName('');setEditingGroup('');setSelected([]);}}}>{t('删除分组')}</button>}</div></FloatingSettings>
          <FloatingSettings title={t('导出词条')} triggerClassName={`${button} px-2`} trigger={<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/></svg>}><p className="mt-3 text-xs leading-6 text-slate-500">{t(chosen.length?'导出选中的 {0} 个词条':'导出当前筛选的 {0} 个词条',{0:chosen.length||entries.length})}</p>{(['csv','pdf','anki','words'] as const).map(format=><button type="button" key={format} disabled={!entries.length||exporting} aria-label={t(({csv:'导出 CSV',pdf:'导出 PDF',anki:'导出 Anki',words:'导出 MOJi 词表'})[format])} className={`${button} mt-2 w-full justify-start`} onClick={()=>void exportCards(format)}>{({csv:'CSV',pdf:'PDF',anki:'Anki · TSV',words:t('MOJi 词表 · TXT')})[format]}</button>)}{exporting&&<p role="status" className="mt-2 text-xs text-slate-500">{t('正在导出……')}</p>}<p className="mt-2 text-xs leading-6 text-slate-500">{t('Anki 文件可按正面、背面、标签三列导入。')}</p><p className="mt-2 text-xs leading-6 text-amber-800">{t('MOJi 暂提供一词一行的纯文本词表，尚未验证你的版本可直接导入。')}</p></FloatingSettings>
        </div></div>
        {selecting&&<div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{t('已选择 {0} 个词条',{0:chosen.length})}</span><button type="button" className="min-h-9 text-indigo-600" onClick={()=>setSelected(chosen.length===entries.length?[]:entries.map(e=>e.key))}>{t(chosen.length===entries.length?'取消全选':'选择当前筛选的全部词条')}</button></div><select aria-label={t('目标分组')} value={destination} onChange={event=>setDestination(event.target.value)} className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"><option value="default">{t('未分组')}</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select><div className="flex flex-wrap gap-1">{[['move','移动到分组'],['add-group','加入分组'],['pending','标为待复习'],['mastered','标为已掌握'],['remove','取消收藏']].map(([action,label])=><button type="button" key={action} disabled={!chosen.length} className={`${button} text-xs ${action==='remove'?'text-rose-700':''}`} onClick={()=>batch(action as 'move'|'add-group'|'pending'|'mastered'|'remove')}>{t(label)}</button>)}</div></div>}
        <div id={`${id}-terms`} role="tabpanel" aria-labelledby={`${id}-tab-${status}`}>
        {!snapshot.ready?<p className="py-10 text-center text-sm text-slate-500">{t('正在读取本地记录，请稍后重试。')}</p>:!entries.length?<p className="py-10 text-center text-sm leading-7 text-slate-500">{t('暂无符合条件的词条。在词条详情中点击星标即可加入。')}</p>:<ul data-page-results tabIndex={-1} className="mt-3 scroll-mt-4 divide-y divide-slate-100 outline-none">{entries.slice((currentPage-1)*20,currentPage*20).map(entry=><li key={entry.key} className="py-4"><div className="flex items-start justify-between gap-2"><div className="flex min-w-0 items-start gap-2">{selecting&&<input type="checkbox" aria-label={t('选择词条 {0}',{0:entry.label})} checked={selectedSet.has(entry.key)} onChange={event=>setSelected(keys=>event.target.checked?[...keys,entry.key]:keys.filter(key=>key!==entry.key))} className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"/>}<button type="button" onClick={()=>onSelect(entry)} className="min-w-0 break-words text-left font-semibold text-indigo-600" lang="ja">{entry.label}</button></div><button type="button" onClick={()=>result(updateTermStudy(entry,'remove'))} aria-label={t('取消词条收藏')} title={t('取消词条收藏')} className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center text-indigo-600"><Star filled/></button></div><p className="mt-1 text-xs text-slate-500">{entry.reading} · {t(entry.pos)}{(entry.groupIds??[]).filter(id=>id!=='default').map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean).map(name=><span key={name} className="ml-2 rounded bg-indigo-50 px-1.5 text-indigo-600">{name}</span>)}</p><p className="mt-2 line-clamp-2 text-xs leading-6 text-slate-600">{entry.meaning||t('释义待补充')}</p>{entry.example&&<details key={String(display.examplesExpanded)} open={display.examplesExpanded} className="mt-2 rounded-lg border-l-2 border-indigo-300 bg-slate-50 px-3 py-2"><summary className="cursor-pointer text-xs text-slate-500">{t('原题例句')}</summary><blockquote lang="ja" className="mt-2 whitespace-pre-line text-sm leading-7">{entry.example.text}</blockquote></details>}<div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-slate-500">{t('已复习 {0} 次',{0:entry.reviews})}</span><button type="button" onClick={()=>{result(updateTermStudy(entry,entry.status==='mastered'?'pending':'mastered'));}} className={`${button} text-xs`}>{t(entry.status==='mastered'?'标为待复习':'标为已掌握')}</button></div></li>)}</ul>}
        {pages > 1 && <Pagination label="词条清单分页" page={currentPage} pageCount={pages} onPageChange={goToPage} className="mt-3" />}
        </div>
      </>}
    </dialog>
  </>;
}
