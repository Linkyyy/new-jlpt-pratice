import { StudyDetailSkeleton } from "../history-skeleton";
import type { Metadata } from "next";
import StudyDetail from "@/app/history/[id]/study-detail";
import { Suspense } from "react";

export const metadata: Metadata = { title: "作答详情 | JLPT Practice", robots: { index: false, follow: false } };
async function SelectedDetail({ params }: PageProps<"/history/[id]">) {
  const { id } = await params;
  return <StudyDetail id={id} />;
}
export default function HistoryDetailPage(props: PageProps<"/history/[id]">) {
  return <Suspense fallback={<StudyDetailSkeleton />}><SelectedDetail {...props} /></Suspense>;
}
