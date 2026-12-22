import { useId } from "react";
import type { QuestionType } from "@/data/practice-papers";

type StudyScene = Exclude<QuestionType, "all"> | "paper" | "exam";
type ToolSymbol = "time" | "back" | "chart" | "vocabulary";

// Shared paper, printed ink and edge colours keep the small drawings legible
// at both the 40 px phone size and 80 px desktop size.
const palette = {
  vocabulary: ["#70b4ff", "#316ef8", "#173ba5", "#9ac7ff"],
  grammar: ["#b5aaff", "#7261ed", "#392b94", "#c5bdff"],
  reading: ["#53d9cf", "#009da9", "#075470", "#90dfde"],
  listening: ["#7cbfff", "#397cef", "#18377d", "#a6d4ff"],
  paper: ["#78bdff", "#3077f8", "#143ca3", "#a9ccff"],
  exam: ["#aca8ff", "#6962ea", "#302e8c", "#b9baff"],
};

export function StudyArt({ name }: { name: StudyScene }) {
  const id = useId();
  const [light, ink, deep, edge] = palette[name];
  const cover = `url(#${id}-cover)`;
  const paper = `url(#${id}-paper)`;
  const accent = "#ff7953";
  return (
    <svg className="jl-illustration" aria-hidden="true" width="80" height="72"
      viewBox="0 0 80 72" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id + "-cover"} x1=".15" x2=".76" y2="1">
          <stop stopColor={light} />
          <stop offset=".58" stopColor={ink} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <linearGradient id={id + "-paper"} x2=".85" y2="1">
          <stop offset=".3" stopColor="#fff" />
          <stop offset="1" stopColor={edge} stopOpacity=".66" />
        </linearGradient>
      </defs>
      {name === "vocabulary" && (
        <>
          <g className="jl-card-back">
            <g transform="rotate(14 47 35)">
              <rect x="26" y="9" width="42" height="50" rx="6" fill={deep} />
              <rect x="26" y="7" width="42" height="50" rx="6" fill={cover} />
              <path d="M62 14v36" stroke="#fff" opacity=".45" strokeWidth="1.5" />
            </g>
          </g>
          <g transform="rotate(-10 32 36)">
            <rect x="11" y="11" width="44" height="52" rx="6" fill={ink} />
            <rect x="11" y="9" width="44" height="51" rx="6" fill="white" />
            <rect x="11" y="9" width="44" height="51" rx="6" fill={paper} stroke={edge} strokeWidth="1.6" />
            <path d="M40 9h8v13l-4-2.8-4 2.8z" fill={accent} />
            <path d="M18 16h8" stroke={light} strokeWidth="2.4" />
            {/* Draw the kana as strokes so a missing Japanese font cannot change the mark. */}
            <path d="M22 28q9 1 18-1m-10-5.5q-4.5 15 1.5 26.5M39 30.5C35 42 20 54 20 43c0-9 25-16 25-3 0 5-4 8-10 9.5"
              stroke={deep} strokeWidth="3.15" />
          </g>
        </>
      )}
      {name === "grammar" && (
        <>
          <g transform="rotate(-7 32 37)">
            <rect x="11" y="10" width="42" height="53" rx="5" fill={deep} />
            <rect x="11" y="8" width="42" height="53" rx="5" fill={cover} />
            <rect x="16" y="8" width="37" height="50" rx="4" fill="white" />
            <rect x="16" y="8" width="37" height="50" rx="4" fill={paper} stroke={edge} strokeWidth="1.5" />
            <path d="M24 21h15" stroke={deep} strokeWidth="3.5" />
            <path d="M24 30h21m-21 7h13" stroke={light} strokeWidth="2.6" />
            <path d="M24 47h9" stroke={accent} strokeWidth="3" />
          </g>
          <g className="jl-pen">
            <g transform="rotate(35 55 36)">
              <path d="M49 14a6 6 0 0 1 12 0v33H49Z" fill={deep} />
              <path d="M49 16a4.5 4.5 0 0 1 9 0v29h-9z" fill={cover} />
              <path d="M49 18h12v3H49z" fill="#ffb254" />
              <path d="M52 25v15" stroke="white" strokeWidth="1.6" opacity=".7" />
              <path d="M49 45h12l-2 5h-8Z" fill={ink} />
              <path d="M51 49h8l2 5-6 10-6-10Z" fill="#ffba60" stroke={deep} strokeWidth="1.4" />
              <path d="M55 55v8" stroke={deep} strokeWidth="1.7" />
              <circle cx="55" cy="55" r="1.6" fill={deep} />
            </g>
          </g>
        </>
      )}
      {name === "reading" && (
        <>
          <path d="M6 18q17-3 34 6 17-9 34-6v37q-19-1-31 7h-6Q25 54 6 55Z" stroke={deep} strokeWidth="3.5" fill={deep} />
          <path d="M5 15q18-3 35 6 17-9 35-6v37q-20-1-32 7h-6Q25 51 5 52Z" fill={cover} stroke={ink} strokeWidth="2" />
          <path d="M10 15q17 0 30 8 13-8 30-8v34q-15-1-30 8-15-9-30-8Z" fill={edge} />
          <path d="M11 10q17 0 29 9 12-9 29-9v36q-15-1-29 8-14-9-29-8Z" fill="white" stroke={edge} strokeWidth="1.5" />
          <path d="M11 10q17 0 29 9v35q-14-9-29-8Z" fill={paper} />
          <path d="M40 19v34" stroke={edge} strokeWidth="1.8" />
          <path d="M17 22q8 0 16 4m-16 3q8 0 16 4m-16 3q6 0 11 2.5" stroke={ink} strokeWidth="2.5" />
          <circle cx="59" cy="22" r="4.2" fill={accent} />
          <path d="m44 40 10-14 5 6 5-4 3 9q-12 0-23 6Z" fill={light} />
          <path d="m44 40 10-14-2 9 13 2q-11 0-21 6Z" fill={ink} />
          <path d="m50 31.6 4-5.6 4.7 5.6-3.2-1-1.4 2.2-1.5-2Z" fill="white" />
          <path d="M19 46.5q4 .4 7 1.4v12L22 56l-3 1.5Z" fill={accent} />
        </>
      )}
      {name === "listening" && (
        <>
          <path d="M12 44V34a28 28 0 1 1 56 0v10" stroke={deep} strokeWidth="5" />
          <path d="M12 41v-8a28 28 0 0 1 56 0v8" stroke={light} strokeWidth="3" />
          <path d="M15 22C23 1 57 1 65 22" stroke={deep} strokeWidth="9" />
          <path d="M15 21C23 0 57 0 65 21" stroke={cover} strokeWidth="8" />
          <path d="M17 17C25 3 46 0 58 11" stroke="white" opacity=".55" strokeWidth="1.7" />
          {[false, true].map((right) => (
            <g key={String(right)} transform={right ? "translate(80) scale(-1 1)" : undefined}>
              <g transform="rotate(-9 18 47)">
                <rect x="6" y="35" width="19" height="25" rx="9" fill={cover} />
                <rect x="15" y="31" width="12" height="33" rx="6" fill={deep} />
                <rect x="15" y="32" width="8" height="29" rx="4" fill={ink} />
                <path d="M10 42v8m9-12v16" stroke="white" strokeWidth="1.8" opacity=".6" />
              </g>
            </g>
          ))}
          <g strokeWidth="3.3" className="jl-wave">
            <path d="M32 40v6" stroke={light} />
            <path d="M40 33v20" stroke={accent} />
            <path d="M48 37v12" stroke={ink} />
          </g>
        </>
      )}
      {name === "paper" && (
        <g transform="rotate(-7 40 36)">
          <rect x="15" y="8" width="48" height="57" rx="6" fill={deep} />
          <rect x="15" y="6" width="48" height="56" rx="6" fill={cover} />
          <rect x="20" y="11" width="38" height="46" rx="3" fill="white" />
          <rect x="20" y="11" width="38" height="46" rx="3" fill={paper} />
          <path d="M33 8a6 6 0 0 1 12 0h5v8H28V8Z" fill={deep} />
          <circle cx="39" cy="8" r="2.3" fill={edge} />
          <path d="M26 25h3m-3 9h3m-3 9h3" stroke={ink} strokeWidth="3" />
          <path d="M35 25h15m-15 9h11m-11 9h7" stroke={light} strokeWidth="3" />
          <circle cx="56" cy="50" r="13" fill={ink} stroke="white" strokeWidth="2.4" />
          <path d="m50 50 4 4 8-9" stroke="white" strokeWidth="3.4" />
        </g>
      )}
      {name === "exam" && (
        <>
          <path d="M40 8v8m17 5 6-7" stroke={deep} strokeWidth="6" />
          <path d="M60 11l6 6" stroke={ink} strokeWidth="5" />
          <rect x="31" y="2" width="18" height="7" rx="2" fill={deep} />
          <circle cx="40" cy="40" r="28" fill={deep} />
          <circle cx="40" cy="38" r="28" fill={cover} />
          <circle cx="40" cy="38" r="22.5" fill="white" />
          <circle cx="40" cy="38" r="22.5" fill={paper} />
          <path d="M40 18a20 20 0 0 1 20 20H40Z" fill={edge} />
          <path d="M40 19v3m0 32v3M21 38h3m32 0h3" stroke={deep} strokeWidth="2.6" />
          <path d="m30 48 10-10" stroke={deep} strokeWidth="4.4" />
          <path d="m40 38 12-13" stroke={accent} strokeWidth="3.6" />
          <circle cx="40" cy="38" r="4" fill={deep} />
        </>
      )}
    </svg>
  );
}

export function ToolIcon({ name }: { name: ToolSymbol }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {name === "time" && <>
        <circle cx="12" cy="12" r="9" stroke="none" fill="currentColor" fillOpacity=".1" />
        <path d="M3 10a9.2 9.2 0 1 1 .6 6M3 5.4V10h4.6" />
        <path d="M12 6.9V12l3.8 2.4" />
      </>}
      {name === "back" && <>
        <rect x="4" y="2.75" width="16" height="18.5" rx="3" fill="currentColor" fillOpacity=".1" />
        <path d="m10 8 5 5m0-5-5 5m-2 4h8" />
      </>}
      {name === "chart" && <>
        <path d="M3 20.5h18" />
        <path d="M5 16V9m7 7V4m7 12v-5" strokeWidth="3.75" />
      </>}
      {name === "vocabulary" && <>
        <path d="M4 19V6a3 3 0 0 1 3-3h13v13H7a3 3 0 0 0 0 6h13" fill="currentColor" fillOpacity=".11" />
        <path d="M12 5.7v1.7m-4 0h8m-1.6 0q-1 4-6 6m1.5-4.5q1.6 3.1 5.7 4.5M19 16v6" strokeWidth="1.55" />
      </>}
    </svg>
  );
}
