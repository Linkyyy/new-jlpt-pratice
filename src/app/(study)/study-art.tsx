export function Mountain() {
  return (
    <svg viewBox="0 0 230 142" fill="none" className="jl-mountain" aria-hidden="true">
      <path d="M0 141Q48 124 80 105L143 52q5-4 11-2l9-1q4-1 8 3l31 28 38 24v43H0" fill="var(--mountain)"/>
      <path d="m89 98 54-46q5-4 11-2l9-1q4-1 8 3l31 28 8 5-25-9 7 10-23-15 5 12-14-10-11 16 1-13-23 22 7-18-20 12 8-12Z" fill="var(--snow)"/>
      <path d="M38 125q36-14 55-31l50-42q5-4 11-2l9-1q4-1 8 3l31 28 38 24" stroke="var(--ridge)" strokeWidth="1.15"/>
      <path d="m50 136 30-17 15 3 35-11 27 2 41-13 12 3 20-5v50H0" fill="var(--hill)"/>
      <path d="M0 142q61-12 97-9t56-7q15-8 27-6l50-10v32Z" fill="var(--slope)"/>
      <path d="M120 33h28m31 9h20M73 64h30" stroke="var(--snow)" strokeWidth="2" strokeLinecap="round"/>
      <path d="M4 77q65 1 76-29c6-16-20-12-12 1 6 10 28 4 44-15" stroke="var(--ridge)" strokeDasharray="3 4"/>
      <path d="m110 29 25-11-9 21-5-7 9-10-12 9Z" fill="var(--jl-brand)"/>
    </svg>
  );
}

export function ProgressRing({ done, total, label }: { done: number; total: number; label?: string }) {
  const percent = total ? (100 * done) / total : 0;
  return (
    <div className="jl-ring" data-long={total >= 100}>
      <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <circle cx="50" cy="50" r="46" stroke="var(--ring-track)" />
        <circle cx="50" cy="50" r="46" stroke="currentColor" pathLength="100" strokeDasharray={`${percent} 100`}
          strokeLinecap="round" transform="rotate(-90 50 50)" />
      </svg>
      {label ? <span>{label}</span> : <span>{done}<small> / {total}</small></span>}
    </div>
  );
}
