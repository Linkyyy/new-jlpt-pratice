import LoadingSkeleton from "@/components/loading-skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";
import FavoritePracticeClient from "./practice-client";

export const metadata: Metadata = { title: "收藏题练习 | JLPT Practice" };

export default function FavoritePracticePage() {
  return <Suspense fallback={<LoadingSkeleton label="正在准备收藏练习……" variant="question" fullPage />}><FavoritePracticeClient /></Suspense>;
}
