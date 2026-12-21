import { useI18n } from "@/lib/i18n";
import type { StudyAttempt, StudyProgress, studyScore } from "@/lib/study-store";
import { Icon } from "../../(study)/icons";
import { ResultMetrics } from "../../(study)/result-report";

export default function ProgressCard({ title, progress, score, attempt }: {
  title: string;
  progress: StudyProgress;
  score: ReturnType<typeof studyScore>;
  attempt: StudyAttempt;
}) {
  const { t } = useI18n();
  const { total, done, draft, empty, sections } = progress;
  const exam = progress.mode === "exam";
  const percent = total ? Math.floor(done * 100 / total) : 0;
  const completion = done && !percent ? "<1%" : percent + "%";
  const metrics: [string, string, string | number][] = [];
  if (exam) {
    metrics.push(["accuracy", "完成度", completion], ["answered", "已作答", done]);
  } else {
    if (score.gradedTotal) {
      metrics.push(["correct", "答对", score.correct], ["incorrect", "答错", score.wrong]);
    } else {
      metrics.push(["answered", "已提交", done]);
    }
    metrics.push(["draft", "待提交", draft]);
  }
  metrics.push(["empty", "未答", empty]);

  return <section className="jl-score jl-progress-card" aria-label={t("作答进度")}>
    <div className="jl-score-sky">
      <h2>{title}</h2>
      <div className="jl-progress-label">
        {exam ? t("已作答") : <>{t("已提交")} <span>{completion}</span></>}
      </div>
      <p aria-label={t(exam ? "已选择 {0}/{1} 题" : "已提交 {0}/{1} 题", {0: done, 1: total})}>
        <strong>{done}</strong><span>/ {total}</span>
      </p>
    </div>
    <ResultMetrics items={metrics}/>
    {!exam && score.pendingSubmitted > 0 && <p className="jl-score-notice">
      {t("已作答但未计分 {0} 题", {0: score.pendingSubmitted})}
    </p>}
    {exam && !!attempt.deadline && <div className="jl-score-time">
      <span><Icon name="time" size={17}/>{t("离开后考试仍会计时。")}</span>
    </div>}
    {sections.length > 1 && <div className="jl-score-sections" role="group" aria-label={t("分项进度")}>
      <h3><Icon name="chart" size={19}/>{t("分项进度")}</h3>
      {sections.map(section => <div key={section.category} className="jl-score-row">
        <div>
          <span>{t(section.category)}</span>
          <strong>{section.done} <small>/ {section.total}</small></strong>
        </div>
        <progress aria-label={t(section.category)} value={section.done} max={section.total}/>
      </div>)}
    </div>}
  </section>;
}
