import SessionLoading from "@/app/practice/session-loading";
import type { Metadata } from "next";
import { Suspense } from "react";
import FavoritePracticeClient from "@/app/favorites/practice/practice-client";

export const metadata: Metadata = { title: "收藏题练习 | JLPT Practice" };

export default function FavoritePracticePage() {
  return <Suspense fallback={<SessionLoading label="正在准备收藏练习……" />}><FavoritePracticeClient /></Suspense>;
}
