import type { ReactNode } from "react";
import { Suspense } from "react";
import Shell from "./shell";
import "./shell.css";
import "./mobile-nav.css";
import "./library.css";
import "./answer.css";
import "./answer-sheet.css";
import "./result-report.css";
import "./session-controls.css";

export const metadata = {
  title: "JLPT Practice",
  icons: { icon: "/v1.1/flight.svg" },
};

export default function StudyLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
