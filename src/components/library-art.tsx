type LibrarySymbol = "stats" | "calendar" | "filter" | "target" | "streak" | "paper" | "completed" | "list" | "cloud";

const paths: Record<LibrarySymbol, string> = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.8M3 12h.8M3 18h.8",
  cloud: "M7 19H6A4.5 4.5 0 0 1 5.4 10a6.5 6.5 0 0 1 12.7-1A5 5 0 0 1 18 19h-1m-5 1V10m-4 4 4-4 4 4",
  stats: "M3 4v16h18M8 15v-4m5 4V5m5 10V8",
  calendar: "M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 14h2m3 0h1m3 0h1M7 17h1m3 0h1",
  filter: "M3 6h5m4 0h9M3 17h10m4 0h4M12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  target: "M19.7 9A8.5 8.5 0 1 1 15 4.3M16 12a4 4 0 1 1-4-4m0 4 9-9m-1 4h-3V4",
  streak: "M13 2c1 5-4 6-4 10-2-1-3-2-3-4-6 10 3 14 6 14 8 0 11-10 1-20ZM9.5 19c0-2.5 2-3 2.5-5 4 3 3 7 0 7a2.5 2.5 0 0 1-2.5-2Z",
  paper: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h7m-7 4h4",
  completed: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6",
};

export function LibraryIcon({ symbol }: { symbol: LibrarySymbol }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[symbol]} />
  </svg>;
}

/** Blue flashcards, also legible when no system Japanese fonts are installed. */
export function LibraryArt() {
  return <svg aria-hidden="true" className="jl-library-art" width="184" height="122" viewBox="0 0 184 122" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="93" cy="102" rx="67" ry="7" fill="var(--jl-tint)" stroke="none" />
    <rect x="38" y="27" width="88" height="70" rx="11" transform="rotate(-13 82 62)" fill="currentColor" />
    <g transform="rotate(7 98 60)">
      <rect x="50" y="24" width="96" height="75" rx="12" fill="var(--jl-card)" />
      <path d="M51 42h94M64 34h3m5 0h3" />
      <path d="M85 56q12 0 26-4m-16-4q-6 20 1 36m12-28q-9 29-23 29c-8 0-3-20 16-22 21-2 21 20 4 23" strokeWidth="3.4" />
    </g>
    <circle cx="138" cy="82" r="17" fill="var(--jl-brand)" stroke="var(--jl-card)" strokeWidth="3" />
    <path d="m131 82 5 5 9-10" stroke="var(--jl-on-brand)" strokeWidth="3" />
    <path d="m146 7 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" fill="var(--jl-brand)" stroke="none" />
    <path d="M31 19v12m-6-6h12M21 70v7m-3.5-3.5h7M164 51v7m-3.5-3.5h7" />
  </svg>;
}
