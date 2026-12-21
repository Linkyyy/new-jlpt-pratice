import type { StudyScene, ToolSymbol } from "../practice-hub";

const accent = "var(--mark-accent)";
const paper = "var(--mark-paper)";

const subjects = {
  vocabulary: (
    <>
      <path fill={accent} d="M25 17a7 7 0 0 1 7-7h28a7 7 0 0 1 7 7v28a7 7 0 0 1-7 7V28a11 11 0 0 0-11-11Z" />
      <rect x="13" y="21" width="43" height="41" rx="7" />
      {/* A path keeps the kana legible even without a Japanese system font. */}
      <path d="M23 35q11 0 19-1m-11-6c-2.6 10-2.1 19.2 2 25m7-15c-3.6 10.1-17.7 19.2-17.7 10.8 0-8.5 23.1-15.3 23.1-3.4q0 6-8 8"
        stroke={paper} fill="none" strokeWidth="3.4" />
    </>
  ),
  grammar: (
    <>
      <path d="M14 17h27M14 32h16M14 47h6" stroke="currentColor" strokeWidth="7" />
      <path d="m28 46 24-24 11 11-24 24-11 2q-3 .5-2-3Z" />
      <path fill={accent} d="m55 19 5-5a4.25 4.25 0 0 1 6 0l5 5a4.25 4.25 0 0 1 0 6l-5 5Z" />
      <path fill={accent} d="m44 58 7-7h14a3.5 3.5 0 0 1 0 7Z" />
    </>
  ),
  reading: (
    <>
      <path d="M9 17q0-3 3-3 15 0 26 7v39Q27 54 12 53q-3 0-3-3Z" />
      <path fill={accent} d="M42 21q11-7 26-7 3 0 3 3v33q0 3-3 3-15 1-26 7Z" />
      <path fill={paper} d="M52 14h9v20l-4.5-3-4.5 3Z" />
    </>
  ),
  listening: (
    <g className="jl-audio-bars" stroke="currentColor" strokeWidth="8">
      <path d="M14 32v8" stroke={accent} />
      <path d="M27 21v30" />
      <path d="M40 13v46" />
      <path d="M53 25v22" />
      <path d="M66 31v10" stroke={accent} />
    </g>
  ),
  paper: (
    <>
      <path d="M17 14a6 6 0 0 1 6-6h22v16a4 4 0 0 0 4 4h14v30a6 6 0 0 1-6 6H23a6 6 0 0 1-6-6Z" />
      <path d="M49 8v16h15Z" fill={accent} />
      <path d="m28 43 8 8 15-17" fill="none" stroke={paper} strokeWidth="5.5" />
    </>
  ),
  exam: (
    <>
      <path d="M33 6h14m12 13 4-4" stroke="currentColor" strokeWidth="6" />
      <circle cx="40" cy="39" r="26" />
      <path d="M40 13a26 26 0 0 1 26 26H40Z" fill={accent} />
      <path d="m40 39 12-12" stroke={paper} strokeWidth="5" />
      <circle cx="40" cy="39" r="4.5" fill={paper} />
    </>
  ),
};

export function StudyArt({ name }: { name: StudyScene }) {
  return (
    <svg className="jl-illustration" aria-hidden="true" width="80" height="72"
      viewBox="0 0 80 72" fill="currentColor" strokeLinecap="round">
      {subjects[name]}
    </svg>
  );
}

const tools = {
  time: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6.5V12l4 2.5" stroke={paper} strokeWidth="2" fill="none" />
    </>
  ),
  back: (
    <>
      <path d="M6 2h12a2 2 0 0 1 2 2v17q0 1.5-1.5.75L12 18.5l-6.5 3.25Q4 22.5 4 21V4a2 2 0 0 1 2-2Z" />
      <path d="m9.5 7 5 5m0-5-5 5" stroke={paper} strokeWidth="2" />
    </>
  ),
  chart: (
    <>
      <rect x="2" y="12" width="5" height="9" rx="1.5" fill={accent} />
      <rect x="9.5" y="3" width="5" height="18" rx="1.5" />
      <rect x="17" y="7" width="5" height="14" rx="1.5" />
    </>
  ),
  vocabulary: (
    <>
      <rect x="3" y="2" width="18" height="20" rx="3" />
      <path d="M12 5v1.7M8 6.7h8m-1.5 0q-1 4-6 6M10 8.5q1.6 3 5.5 4.5M6 18h15"
        fill="none" stroke={paper} strokeWidth="1.6" />
    </>
  ),
};

export function ToolIcon({ name }: { name: ToolSymbol }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" strokeLinecap="round">
      {tools[name]}
    </svg>
  );
}
