import { useId } from "react";
import type { QuestionType } from "@/data/practice-papers";

type Scene = Exclude<QuestionType, "all"> | "paper" | "exam";
const tones = {
  vocabulary: ["#70bcff", "#3168fb", "#1441c6"],
  grammar: ["#bcacff", "#8764f3", "#6234d6"],
  reading: ["#5ee4db", "#0cb2b4", "#017687"],
  listening: ["#ffbd71", "#ff8348", "#ee542d"],
  paper: ["#7ebfff", "#3d80ff", "#2550df"],
  exam: ["#adabff", "#786bfa", "#4736c8"],
};

export default function StudyArt({ name }: { name: Scene }) {
  const id = useId();
  const [light, medium, dark] = tones[name];
  const paint = "url(#" + id + ")";
  return (
    <svg aria-hidden="true" width="80" height="72" viewBox="0 0 80 72" fill="none">
      <defs>
        <linearGradient id={id} x2=".76" y2="1">
          <stop stopColor={light} />
          <stop offset=".68" stopColor={medium} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="64" rx="23" ry="3" fill={dark} opacity=".1" />
      {name === "vocabulary" && (
        <>
          <rect x="31" y="7" width="37" height="48" rx="7" transform="rotate(13 49 31)" fill={light} />
          <g transform="rotate(-12 35 35)">
            <rect x="13" y="10" width="43" height="52" rx="8" fill={dark} />
            <rect x="13" y="7" width="43" height="52" rx="8" fill={paint} />
            <path d="M23 12h15" stroke="white" opacity=".5" strokeWidth="2.5" strokeLinecap="round" />
            <text x="34.5" y="43" fontSize="29" fontWeight="800" textAnchor="middle" fill="white">
              あ
            </text>
          </g>
        </>
      )}
      {name === "grammar" && (
        <g transform="rotate(-8 40 34)">
          <rect x="13" y="11" width="42" height="50" rx="8" fill={dark} />
          <rect x="13" y="8" width="42" height="50" rx="8" fill={paint} />
          <path d="M23 21h20M23 30h13M23 39h8" stroke="white" strokeWidth="4" strokeLinecap="round" />
          <g transform="rotate(43 54 37)">
            <rect x="47" y="9" width="15" height="42" rx="4" fill="#ffb44b" />
            <path d="M47 50h15l-6 12q-1.5 3-3 0Z" fill="#ffecd2" />
            <path d="m51 58 3.5 6 3.5-6Z" fill={dark} />
            <path d="M47 16h15v6H47Z" fill="white" />
            <path d="M48 22h4v28h-4Z" fill="#ffda71" />
            <path d="M59 22h3v28h-3Z" fill="#ea8240" />
          </g>
        </g>
      )}
      {name === "reading" && (
        <g transform="rotate(-7 40 34)" strokeLinejoin="round">
          <path
            d="M7 20q14-4 33 6 18-10 33-6v36q-19-2-33 6-14-8-33-6z"
            fill={dark}
            stroke={dark}
            strokeWidth="4"
          />
          <path
            d="M7 17q15-5 33 5 18-10 33-5v34q-17-2-33 7-14-9-33-7Z"
            fill={light}
            stroke={light}
            strokeWidth="3"
          />
          <path d="M12 12q16-3 28 7v36q-10-9-28-9Z" fill="white" stroke={light} strokeWidth="2" />
          <path d="M40 19q14-10 28-7v34q-16 0-28 9Z" fill={paint} />
          <path
            d="M19 22q6 0 14 4m-14 5q6 0 14 4m-14 5q6 0 10 2"
            stroke={medium}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M57 12.5v18l-4-2-4 5V14.5Z" fill="#ffcf6c" />
        </g>
      )}
      {name === "listening" && (
        <g transform="rotate(10 40 34)">
          <path d="M12 46V35a28 28 0 0 1 56 0v11" stroke={dark} strokeWidth="7" />
          <path d="M12 43V34a28 28 0 0 1 56 0v9" stroke={paint} strokeWidth="8" />
          <path d="M18 19q12-18 33-11" stroke="white" opacity=".55" strokeWidth="2.5" strokeLinecap="round" />
          {[0, 1].map((index) => (
            <g key={index} transform={index ? "translate(80 0) scale(-1 1)" : undefined}>
              <rect x="5" y="34" width="23" height="25" rx="11" fill={paint} />
              <rect x="16" y="29" width="15" height="33" rx="7.5" fill={dark} />
              <rect x="16" y="29" width="12" height="31" rx="6" fill={paint} />
              <path d="M20 36v11" stroke="#ffe5b7" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
      {name === "paper" && (
        <g transform="rotate(10 40 34)">
          <rect x="15" y="8" width="49" height="57" rx="9" fill={dark} />
          <rect x="15" y="6" width="49" height="57" rx="9" fill={paint} />
          <rect x="21" y="12" width="37" height="44" rx="4" fill="#fff" />
          <rect x="28" y="4" width="23" height="12" rx="5" fill={dark} />
          <path d="M29 26h20M29 34h11m-11 9h7" stroke={light} strokeWidth="4" strokeLinecap="round" />
          <circle cx="56" cy="48" r="13.5" fill="#ffb43c" />
          <path
            d="m50 48 4 4 8-8"
            stroke="white"
            strokeWidth="3.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      )}
      {name === "exam" && (
        <g transform="rotate(12 40 37)">
          <path d="M40 6v9m20 5 4-4" stroke={dark} strokeWidth="7" />
          <rect x="30" y="2" width="20" height="9" rx="4" fill={paint} />
          <circle cx="40" cy="40" r="28" fill={dark} />
          <circle cx="40" cy="38" r="28" fill={paint} />
          <circle cx="40" cy="38" r="21.5" fill="white" />
          <path d="M40 20a18 18 0 0 1 18 18H40Z" fill="#ffcf69" />
          <path d="M40 23v15l-9 7" stroke={dark} strokeWidth="4" strokeLinecap="round" />
          <circle cx="40" cy="38" r="4" fill={medium} />
        </g>
      )}
    </svg>
  );
}
