// CSS chooses the mark from the saved design before hydration.
export function MenuMark({ label }: { label: string }) {
  return (
    <span className="jl-menu-mark" aria-hidden="true">
      <span>{label}</span>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline className="jl-menu-up" points="6 15 12 9 18 15" />
        <g className="jl-menu-bars">
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="18" x2="20" y2="18" />
        </g>
        <g className="jl-menu-grid">
          <rect x="4" y="4" width="6" height="6" />
          <rect x="14" y="4" width="6" height="6" />
          <rect x="4" y="14" width="6" height="6" />
          <rect x="14" y="14" width="6" height="6" />
        </g>
        <g className="jl-menu-lines">
          <line x1="4" y1="8.5" x2="20" y2="8.5" />
          <line x1="10" y1="15.5" x2="20" y2="15.5" />
        </g>
        <g className="jl-menu-close">
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </g>
      </svg>
    </span>
  );
}

const paths = {
  practice: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  history: "M4 20v-7m8 7V4m8 16V9",
  favorites: "M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-4.5Z",
  settings: "M9.4 4.3 10 2h4l.6 2.3 2.1 1.3 2.4-.7 2 3.5-1.8 1.8v3.6l1.8 1.8-2 3.5-2.4-.7-2.1 1.3L14 22h-4l-.6-2.3-2.1-1.3-2.4.7-2-3.5 1.8-1.8v-3.6L2.9 8.4l2-3.5 2.4.7ZM15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0",
  account: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4.4 21v-1c0-3.7 3-5.5 7.6-5.5s7.6 1.8 7.6 5.5v1",
};

export function MobileNavArt({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" className="jl-menu-art" viewBox="0 0 24 24" width="21" height="21"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
