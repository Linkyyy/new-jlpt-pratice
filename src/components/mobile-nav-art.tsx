import { useId } from "react";

// Four tiles echo the layout of the open menu. The mark stays readable when docked.
export function MenuMark() {
  const id = useId();
  const enamel = "url(#" + id + ")";
  return (
    <svg aria-hidden="true" className="jl-menu-mark" viewBox="0 0 32 32" width="30" height="30" fill="none">
      <defs>
        <linearGradient id={id} x1=".2" x2=".65" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#c9eaff" />
        </linearGradient>
      </defs>
      <g fill={enamel} stroke="white" strokeWidth="1">
        <rect x="3.7" y="3.7" width="10" height="10" rx="3" />
        <rect x="3.7" y="18" width="10" height="10" rx="3" />
        <rect x="18" y="18" width="10" height="10" rx="3" />
        <rect x="18.4" y="3.3" width="10" height="10" rx="3" transform="rotate(14 23.4 8.3)" fill="#ffcd66" stroke="#ffecad" />
      </g>
      <g stroke="white" strokeWidth="3" strokeLinecap="round">
        <line x1="7.5" y1="7.5" x2="24.5" y2="24.5" />
        <line x1="24.5" y1="7.5" x2="7.5" y2="24.5" />
      </g>
    </svg>
  );
}

const colors = {
  practice: ["#79c4ff", "#347afa", "#173da9"],
  history: ["#c0acff", "#8264fa", "#4933ac"],
  favorites: ["#ffea8b", "#ffb62e", "#e26418"],
  settings: ["#75ebe0", "#0ab5ac", "#056c88"],
  account: ["#81ccff", "#4184ff", "#1e4acf"],
};
const gear = "M27 5h10l2 6 5 2 6-2 7 7-3 6 2 5 6 2v10l-6 2-2 5 3 6-7 7-6-3-5 2-2 6H27l-2-6-5-2-6 3-7-7 3-6-2-5-6-2V31l6-2 2-5-3-6 7-7 6 2 5-2Z";
const star = "M28.5 7a4 4 0 0 1 7 0l7 13.2 14.7 2.3a4 4 0 0 1 2.1 6.9L48.8 40l2.4 14.6a4 4 0 0 1-5.9 4.2L32 51.9l-13.3 6.9a4 4 0 0 1-5.9-4.2L15.2 40 4.7 29.4a4 4 0 0 1 2.1-6.9l14.7-2.3Z";

export function MobileNavArt({ name }: { name: keyof typeof colors }) {
  const id = useId();
  const [light, ink, deep] = colors[name];
  const fill = "url(#" + id + ")";
  return (
    <svg aria-hidden="true" className="jl-menu-art" viewBox="0 0 64 64" width="42" height="42"
      fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id} x1=".22" x2=".7" y2="1">
          <stop stopColor={light} />
          <stop offset=".56" stopColor={ink} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
      </defs>
      {name === "practice" && (
        <g transform="rotate(-9 32 32)">
          <rect x="9" y="8" width="42" height="51" rx="6" fill={deep} />
          <rect x="9" y="5" width="42" height="50" rx="6" fill={fill} />
          <path d="M16 7v46" stroke={deep} strokeWidth="2" opacity=".45" />
          <path d="M18 7v45" stroke="white" opacity=".6" />
          <path d="M35 5h8v13l-4-3-4 3Z" fill="#ff9651" />
          <path d="M24 25q8 1 16-1m-10-5q-3 14 1 23m7-14c-4 11-16 20-16 11 0-7 21-14 21-3 0 4-3 7-8 8"
            stroke="white" strokeWidth="3.3" />
          <path d="M14 52h32" stroke={light} strokeWidth="2.5" />
          <circle cx="47" cy="48" r="12" fill="white" stroke="#c0ddff" strokeWidth="2" />
          <path d="m45 43 7 5-7 5Z" fill={ink} stroke={ink} strokeWidth="2" />
        </g>
      )}
      {name === "history" && (
        <>
          {[34, 26, 17].map((y, i) => (
            <g key={y} transform={`translate(${7 + i * 18} ${y})`}>
              <rect y="3" width="13" height={54 - y} rx="3" fill={deep} />
              <rect width="13" height={54 - y} rx="3" fill={fill} />
              <path d="M3.5 5v8" stroke="white" strokeWidth="2" opacity=".64" />
            </g>
          ))}
          <path d="m7 25 14-12 9 4L46 5m-9 0h9l-2 8" stroke="#ff8549" strokeWidth="4.5" />
        </>
      )}
      {name === "favorites" && (
        <>
          <path d={star} fill={deep} transform="translate(0 2)" />
          <path d={star} fill={fill} stroke="#ffab29" strokeWidth="1.4" />
          <path d="m10 27 14-2.4L32 10" stroke="#fff8d1" strokeWidth="3.8" />
          <path d="m32 35 16 19-16-8-15 8Z" fill="#ffdb67" />
          <path d="M51 2q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8Z" fill="#ff9349" />
        </>
      )}
      {name === "settings" && (
        <g transform="translate(3.2 -1.5) scale(.9) rotate(10 32 36)">
          <path d={gear} fill={deep} stroke={deep} strokeWidth="2" transform="translate(0 2)" />
          <path d={gear} fill={fill} stroke={ink} strokeWidth="2" />
          <circle cx="32" cy="36" r="18" fill={deep} />
          <circle cx="32" cy="37.5" r="16.5" fill="#e5fffb" />
          <circle cx="32" cy="36" r="10" fill={fill} />
          <path d="M11 34a21 21 0 0 1 20-19" stroke="#c9fff4" strokeWidth="3.2" />
        </g>
      )}
      {name === "account" && (
        <>
          <circle cx="32" cy="32" r="31" fill={light} fillOpacity=".18" />
          <circle cx="32" cy="22" r="12" fill={fill} />
          <path d="M12 48c3-17 37-17 40 0 0 10-40 10-40 0Z" fill={fill} />
          <path d="M25 19q1-4 6-5m-13 33q2-5 9-6" stroke="#fff" strokeWidth="2.5" opacity=".7" />
        </>
      )}
    </svg>
  );
}
