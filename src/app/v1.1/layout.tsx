import type { ReactNode } from "react";
import { Suspense } from "react";
import Shell from "./shell";
import "./shell.css";
import "./library.css";
import "./answer.css";

export const metadata = { title: "JLPT Practice", robots: { index: false, follow: false } };

export default function StudyLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><Shell>{children}</Shell></Suspense>;
}
