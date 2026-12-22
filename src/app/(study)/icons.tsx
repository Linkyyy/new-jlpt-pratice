import type { DisplayMode } from "@/lib/display-config";

const symbols = {
  paper: "M6 3h8l5 5v11q0 2-2 2H6q-2 0-2-2V5q0-2 2-2Zm8 0v6h5M8 12h7m-7 4h5",
  timer: "M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8v5l3 2M10 1h4",
  cards: "M13 19h6q2 0 2-2V6q0-2-2-2H8q-2 0-2 2v1M3 10h13v11H3zM7 14h5m-5 3h3",
  close: "M6 6l12 12M6 18 18 6",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  book: "M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14",
  chart: "M4 20V10h3v10H4Zm6.5 0V4h3v16h-3Zm6.5 0V8h3v12h-3Z",
  bookmark: "M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z",
  gear: "M9 5 10 2h4l1 3 2 1 3-.3 2 3.6-2 2v1.6l2 2-2 3.5-3-.3-2 1-1 3h-4l-1-3-2-1-3 .3-2-3.5 2-2v-1.6l-2-2 2-3.6 3 .3ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  moon: "M21 14a9 9 0 0 1-11-11 9.5 9.5 0 1 0 11 11Z",
  palette: "M12 2.5a9.5 9.5 0 1 0 0 19c1.6 0 2.5-1.6 1.7-3l-.5-.9a2 2 0 0 1 1.7-3h2.4c2.6 0 4.2-1.7 4.2-4.1C21.5 6 17.2 2.5 12 2.5ZM7 9.5h.5M11 6.8h.5M16 8h.5M6.6 14h.5",
  leaf: "M6 18C1 8 12 6 20 3c1 10-2 20-14 15Zm-3 3 11-11",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6m12.8 12.8L20 20M4 20l1.6-1.6M18.4 5.6 20 4",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "m6 9 6 6 6-6",
  next: "m9 6 6 6-6 6",
  shield: "M12 2 3.5 5.5V11c0 5.2 3.7 9 8.5 11 4.8-2 8.5-5.8 8.5-11V5.5L12 2Zm-3.5 9.5 2.4 2.4 4.8-5",
  check: "m5 12 4.5 4.5L19 7",
  all: "M8 5H5a1 1 0 0 0-1 1v15h16V6a1 1 0 0 0-1-1h-3M8 3h8v4H8zM8 12h8m-8 4h5",
  vocabulary: "M4 20V5a2 2 0 0 1 2-2h13v14H7a3 3 0 0 0-3 3Zm0 0q0 1 2 1h13v-4M9 13l2.5-6 2.5 6m-4-2h3",
  grammar: "M3 6h11M3 11h8M3 16h5m2 4 1-4L19 8l3 3-8 8-4 1ZM17 10l3 3",
  reading:
    "M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14M6 9l2 .3M6 13l2 .3m8-4 2-.3m-2 4.3 2-.3",
  listening:
    "M3 16v-4a9 9 0 1 1 18 0v4M3 14a2 2 0 0 1 2-2h2v9H5a2 2 0 0 1-2-2Zm18 0a2 2 0 0 0-2-2h-2v9h2a2 2 0 0 0 2-2Z",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l3 2",
  target: "M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 6-6m0 0V3l3-2v4l-2 2Z",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2",
  shuffle: "M3 6h2c6 0 7 12 12 12h4m-4-4 4 4-4 4M3 18h2c2 0 3-1 4-3m5-6q1-3 4-3h3m-4 4 4-4-4-4",
  tools: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 4.5 2.6c-1 .5-1.5 1-1.5 2.4m0 3v.1",
  back: "M4 5v6h6M4 11c1-5 4-7 8.5-7a8 8 0 1 1-7 12",
  external: "M6 18 18 6M6 6h12v12",
  flame: "M12 2C11 8 5 9 5 15a7 7 0 0 0 14 0c0-3-1-5-3-7l-1 4c-2-3 0-6-3-10Z",
};
export type SymbolName = keyof typeof symbols;
const modeIcons = { light: "sun", dark: "moon", green: "leaf" } as const;

export function ModeIcon({ mode, size = 19 }: { mode: DisplayMode; size?: number }) {
  return <Icon name={modeIcons[mode]} size={size} />;
}

export function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}
