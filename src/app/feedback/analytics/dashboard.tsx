"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useState } from "react";
import { SESSION_EVENT } from "@/lib/cloud-sync";
import { Icon } from "../../(study)/icons";
import LoadingSkeleton from "@/components/loading-skeleton";
import type { AnalyticsQuestion, AnalyticsReport, AnalyticsTotals } from "@/lib/analytics";
import { flushAnalytics } from "@/lib/analytics-client";
import { features, pages } from "@/lib/analytics-features";
import { levels, questionCategories } from "@/data/practice-question";
import "./dashboard.css";

const num = (value: number) => value.toLocaleString("zh-CN");
type Grades = Pick<AnalyticsTotals, "correct" | "incorrect">;
function ratio({ correct, incorrect }: Grades) {
  return correct + incorrect > 0 ? correct / (correct + incorrect) : null;
}
function accuracy(value: Grades) {
  const n = ratio(value);
  return n === null ? "—" : (n * 100).toFixed(1).replace(/\.0$/, "") + "%";
}

const metrics = [
  ["visitors", "独立访客", "home"], ["views", "页面浏览", "paper"],
  ["clicks", "功能点击", "target"], ["completed", "完成题次", "check"],
] as const;

function Overview({ report }: { report: AnalyticsReport }) {
  const [metric, setMetric] = useState<(typeof metrics)[number][0]>("visitors");
  const [selected, setSelected] = useState(report.days - 1);
  const { totals, daily } = report, focus = daily[selected];
  const max = Math.max(1, ...daily.map(day => day[metric]));
  const label = metrics.find(([key]) => key === metric)![1];
  return <>
    <div className="usage-cards">
      {metrics.map(([key, text, icon]) => <button type="button" key={key} aria-pressed={metric === key}
        onClick={() => setMetric(key)}>
        <span><Icon name={icon} size={17} />{text}</span><strong>{num(totals[key])}</strong>
      </button>)}
    </div>
    <div className="usage-overview">
      <section>
        <div className="usage-row">
          <h2>{label}{report.days === 1 ? "" : "趋势"}</h2>
          <output>{focus.day.slice(5).replace("-", "/")}　<b>{num(focus[metric])}</b></output>
        </div>
        {report.days === 1
          ? <p className="usage-empty">切换到近 7 天或 30 天查看每日变化。</p>
          : <div className="usage-bars" role="group" aria-label={label + "每日数据"}>
              {daily.map((datum, index) => <button key={datum.day} type="button"
                aria-label={datum.day + " " + label + " " + num(datum[metric])}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)} onFocus={() => setSelected(index)} onMouseEnter={() => setSelected(index)}>
                <i style={{height: datum[metric] ? Math.max(2, datum[metric] / max * 100) + "%" : 0}} />
                {(report.days === 7 || [0, 7, 14, 21, 29].includes(index)) && <small>{datum.day.slice(8)}</small>}
              </button>)}
            </div>}
      </section>
      <section>
        <div className="usage-row"><h2>作答正确率</h2><strong>{accuracy(totals)}</strong></div>
        <div className="usage-grade">
          <i style={{flex: totals.correct}}/><i style={{flex: totals.incorrect}}/><i style={{flex: totals.ungraded}}/>
        </div>
        <div className="usage-grades">
          <span>正确 <b>{num(totals.correct)}</b></span>
          <span>错误 <b>{num(totals.incorrect)}</b></span>
          <span>未计分 <b>{num(totals.ungraded)}</b></span>
        </div>
        <div className="usage-row usage-modes">
          <span>练习 <b>{num(totals.practice)}</b> 题</span>
          <span>考试 <b>{num(totals.exam)}</b> 题</span>
        </div>
      </section>
    </div>
  </>;
}

const size = 12;
function Pager({ count, page, go }: { count: number; page: number; go: (page: number) => void }) {
  if (count === 0) return <p className="usage-empty">这个范围内还没有记录。</p>;
  const last = Math.ceil(count / size);
  return <div className="usage-row usage-pager">
    <span>共 {num(count)} 条</span>
    {last > 1 && <div className="usage-inline">
      <button type="button" disabled={page <= 1} onClick={() => go(page - 1)}>上一页</button>
      <span>{page} / {last}</span>
      <button type="button" disabled={page >= last} onClick={() => go(page + 1)}>下一页</button>
    </div>}
  </div>;
}
function Reach({ report, kind }: { report: AnalyticsReport; kind: "pages" | "features" }) {
  const [query, setQuery] = useState(""), [order, setOrder] = useState("count"), [page, go] = useState(1);
  const byFeature = kind === "features";
  const search = query.trim().toLowerCase();
  const rows = (byFeature
    ? report.features.map(row => ({ ...row, label: features[row.key] }))
    : report.pages.map(row => ({ ...row, label: pages[row.key] })))
    .filter(row => !search || row.label.toLowerCase().includes(search) || row.key.toLowerCase().includes(search))
    .sort((a,b) => order === "count" ? b.count - a.count : b.visitors - a.visitors);
  const max = Math.max(1, ...rows.map(row => row.count));
  return <>
    <div className="usage-controls">
      <input type="search" placeholder={byFeature ? "搜索功能" : "搜索页面"} aria-label={byFeature ? "搜索功能" : "搜索页面"}
        value={query} onChange={e => { setQuery(e.target.value); go(1); }} />
      <select aria-label="数据排序" value={order} onChange={e => { setOrder(e.target.value); go(1); }}>
        <option value="count">{byFeature ? "点击最多" : "浏览最多"}</option><option value="visitors">访客最多</option>
      </select>
    </div>
    {rows.length > 0 && <table className="usage-reach">
      <thead><tr><th>{byFeature ? "功能" : "页面"}</th><th>{byFeature ? "点击次数" : "浏览次数"}</th><th>独立访客</th></tr></thead>
      <tbody>{rows.slice((page-1)*size, page*size).map(row => <tr key={row.key}>
        <th scope="row">{row.label}<small>{row.key}</small></th>
        <td><div><span><i style={{width: row.count / max * 100 + "%"}} /></span><b>{num(row.count)}</b></div></td>
        <td>{num(row.visitors)}</td>
      </tr>)}</tbody>
    </table>}
    <Pager count={rows.length} page={page} go={go}/>
  </>;
}

const categories: Record<string,string> = { "词汇": "vocabulary", "语法": "grammar", "阅读": "reading", "听力": "listening" };
function questionHref(q: AnalyticsQuestion) {
  return "/practice?" + new URLSearchParams({ source:q.source, level:q.level, year:q.period,
    type:categories[q.category] ?? "all", mode:"practice", question:q.questionId });
}
function title(q: AnalyticsQuestion) {
  const period = q.period.length === 6 ? q.period.slice(0,4) + "/" + q.period.slice(4) : q.period;
  const number = q.questionNumber ?? (q.source === "original" ? q.questionId.split("-").at(-1) : null);
  return [q.level, period, q.category, number ? "第 " + number + " 题" : ""].filter(Boolean).join(" · ");
}

const columns = [
  ["completed","完成"], ["accuracy","正确率"], ["correct","正确"], ["incorrect","错误"],
  ["ungraded","未计分"], ["visitors","访客"], ["practice","练习"], ["exam","考试"],
] as const;
function Questions({ questions }: { questions: AnalyticsQuestion[] }) {
  const [query,setQuery] = useState(""), [level,setLevel] = useState(""), [category,setCategory] = useState("");
  const [order,setOrder] = useState("completed"), [page,go] = useState(1);
  const rows = useMemo(() => {
    const search = query.toLowerCase().trim();
    return questions.filter(q => (!level || q.level === level) && (!category || q.category === category)
      && (!search || q.questionId.toLowerCase().includes(search) || title(q).toLowerCase().includes(search)))
      .sort((a,b) => {
        switch (order) {
          case "visitors": return b.visitors - a.visitors;
          case "incorrect": return b.incorrect - a.incorrect;
          case "low": return (ratio(a) ?? 2) - (ratio(b) ?? 2);
          case "high": return (ratio(b) ?? -1) - (ratio(a) ?? -1);
          default: return b.completed - a.completed;
        }
      });
  }, [questions, level, category, query, order]);
  return <>
    <div className="usage-controls">
      <input type="search" placeholder="题目 ID、场次或题号" aria-label="搜索题目" value={query}
        onChange={e => { setQuery(e.target.value); go(1); }} />
      <select aria-label="等级" value={level} onChange={e => { setLevel(e.target.value); go(1); }}>
        <option value="">全部等级</option>{levels.map(v => <option key={v}>{v}</option>)}
      </select>
      <select aria-label="题型" value={category} onChange={e => { setCategory(e.target.value); go(1); }}>
        <option value="">全部题型</option>{questionCategories.map(v => <option key={v}>{v}</option>)}
      </select>
      <select aria-label="题目排序" value={order} onChange={e => { setOrder(e.target.value); go(1); }}>
        <option value="completed">完成最多</option><option value="incorrect">错误最多</option>
        <option value="low">正确率最低</option><option value="high">正确率最高</option><option value="visitors">访客最多</option>
      </select>
    </div>
    {rows.length > 0 && <div className="usage-scroll" tabIndex={0} role="region" aria-label="题目数据">
      <table className="usage-questions">
        <thead><tr><th>题目</th>{columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
        <tbody>{rows.slice((page-1)*size, page*size).map(q => <tr key={q.questionId}>
          <th scope="row"><a href={questionHref(q)} target="_blank" rel="noopener noreferrer">{title(q)} ↗</a><small>{q.questionId}</small></th>
          {columns.map(([key, label]) => <td key={key}>
            <span aria-hidden="true">{label}</span>{key === "accuracy" ? <b>{accuracy(q)}</b> : num(q[key])}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>}
    <Pager count={rows.length} page={page} go={go} />
  </>;
}

export default function AnalyticsDashboard() {
  const [days, setDays] = useState(7), [version, setVersion] = useState(0);
  const [tab, setTab] = useState<"pages" | "features" | "questions">("features");
  const [data, setData] = useState<AnalyticsReport | null>(null), [error, setError] = useState("");
  const loading = !data && !error;
  function refresh(period: number) { setDays(period); setVersion(v => v + 1); setData(null); setError(""); }
  useLayoutEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); setData(null); setError("读取数据超时，请稍后重试。"); }, 30000);
    // Cached routes and the browser's back/forward cache can outlive an admin session.
    function discard() {
      controller.abort();
      clearTimeout(timeout);
      setData(null);
      setError("");
    }
    function accountChanged(event: StorageEvent) {
      if (event.key !== SESSION_EVENT && event.key !== null) return;
      discard();
      setVersion(v => v + 1);
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) setVersion(v => v + 1);
    }
    window.addEventListener("storage", accountChanged);
    window.addEventListener("pagehide", discard);
    window.addEventListener("pageshow", restored);
    async function fetchReport() {
      try {
        await flushAnalytics();
        if (controller.signal.aborted) return;
        const res = await fetch("/api/analytics?days=" + days, {cache:"no-store", credentials:"same-origin",
          signal:controller.signal});
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "暂时无法查看统计。");
        if (!controller.signal.aborted) setData(payload);
      } catch (e) {
        if (controller.signal.aborted) return;
        setData(null);
        setError(e instanceof Error && e.name === "Error" ? e.message : "读取数据失败，请稍后重试。");
      } finally { clearTimeout(timeout); }
    }
    void fetchReport();
    return () => {
      window.removeEventListener("storage", accountChanged);
      window.removeEventListener("pagehide", discard);
      window.removeEventListener("pageshow", restored);
      discard();
    };
  }, [days, version]);
  return <main lang="zh-CN" className="usage-board"><div>
    <Link href="/feedback" className="usage-back">← 反馈管理</Link>
    <header className="usage-row">
      <div>
        <h1>站点数据</h1>
        <p>{data ? data.from === data.to ? data.to : data.from + " – " + data.to : "按自然日统计"} · 日本时间</p>
      </div>
      <div className="usage-inline">
        <div className="usage-range" role="group" aria-label="统计范围">
          {[1,7,30].map(n => <button type="button" key={n} aria-pressed={days===n} onClick={() => refresh(n)}>
            {n === 1 ? "今天" : "近 " + n + " 天"}
          </button>)}
        </div>
        <button type="button" className="usage-refresh" disabled={loading} onClick={() => refresh(days)}><Icon name="back" size={16}/>刷新</button>
      </div>
    </header>
    {loading ? <LoadingSkeleton label="正在读取站点数据……"/> : !data
      ? <section role="alert"><p>{error}</p><Link className="usage-back" href="/">返回首页登录管理员账号 →</Link></section>
      : <>
        <Overview report={data} />
        <section>
          <div className="usage-tabs" role="group" aria-label="统计明细">
            {([["features", "功能点击"], ["pages", "页面访问"], ["questions", "题目表现"]] as const).map(([id,text]) =>
              <button key={id} type="button" aria-pressed={tab===id} onClick={() => setTab(id)}>{text}</button>)}
          </div>
          {tab === "questions" ? <Questions questions={data.questions}/> : <Reach key={tab} kind={tab} report={data}/>}
        </section>
        <footer>仅汇总开启匿名统计的浏览器，数据可能延迟数分钟。同一浏览器在统计期内按随机标识去重，标识每 30 天更换。
          功能点击按入口和控件操作统计。练习提交或考试交卷后，同一份作答中的同一道题只计一次。正确率仅计算有标准答案的已提交题目。</footer>
      </>}
  </div></main>;
}
