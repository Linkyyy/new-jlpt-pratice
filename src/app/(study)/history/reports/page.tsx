import type { Metadata } from "next";
import { Suspense } from "react";
import LoadingSkeleton from "@/components/loading-skeleton";
import StudyReportArchive from "@/app/history/reports/study-report-archive";

export const metadata: Metadata = { title: "学习报告查询 | JLPT Practice", robots: { index: false, follow: false } };

export default function ReportsPage() {
  return <Suspense fallback={<main className="mx-auto w-full max-w-5xl p-4"><LoadingSkeleton label="正在读取学习记录……" /></main>}>
    <StudyReportArchive />
  </Suspense>;
}
