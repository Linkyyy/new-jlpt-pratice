type LibrarySymbol = "stats" | "calendar" | "filter" | "target" | "streak" | "paper" | "completed";

const paths: Record<LibrarySymbol, string> = {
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

/** A small reading illustration for the first visit or an empty selection. */
export function LibraryArt() {
  return <svg aria-hidden="true" className="jl-library-art" width="184" height="122" viewBox="0 0 184 122" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="93" cy="61" r="56" fill="var(--jl-tint)" stroke="none" />
    <circle cx="94" cy="41" r="21" fill="var(--jl-accent)" stroke="none" />
    <path d="M24 103h136m-145 0h2m151 0h3M25 41h10m-5-5v10M135 13v9m-4-4h8" />
    <path d="m145 28 4 10 9 4-9 4-4 10-4-10-9-4 9-4Z" fill="var(--jl-warm)" />
    <path d="M92 60Q64 44 38 57v43q27-9 54 3 27-12 54-3V57q-26-13-54 3Z" fill="currentColor" />
    <path d="M92 56Q70 39 46 47v45q24-6 46 10 22-16 46-10V47q-24-8-46 9Zm0 0v46" fill="var(--jl-card)" />
    <path d="M56 59q14-2 26 5m-26 7q14-2 26 5m-26 6q8-1 13 0m33-18 8-4m-8 16q12-7 26-5m-26 16q12-7 21-6" />
    <path d="M115 46q6-2 12-1v21l-6-4-6 6Z" fill="var(--jl-warm)" />
  </svg>;
}
