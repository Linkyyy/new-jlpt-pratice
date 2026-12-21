"use client";

import { useRef } from "react";
import { useI18n } from "@/lib/i18n";

// All coordinates follow the 1800 × 600 Tokyo illustration.
const route = "M1139 291 C1300 233 1427 84 1820 84";
const petals = [
  [1020, 125, 1.12], [1200, 395, 0.73], [875, 226, 0.84],
  [1460, 278, 1.22], [1260, 91, 0.72], [1030, 442, 0.95],
];

export default function SkyFlight() {
  const { t } = useI18n();
  const overlay = useRef<SVGGElement>(null);
  const lift = useRef<SVGGElement>(null);
  const paper = useRef<SVGGElement>(null);
  const wind = useRef<SVGGElement>(null);
  const trail = useRef<SVGPathElement>(null);

  function play(launch: boolean) {
    const plane = paper.current;
    const gust = wind.current;
    if (!plane || !gust || !overlay.current || !lift.current || !trail.current) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || plane.getAnimations().length) return;

    // Each gust finishes by itself, even if the pointer has already left.
    if (!gust.getAnimations({ subtree: true }).length) {
      gust.querySelectorAll("path").forEach((line, i) => {
        line.animate([
          { strokeDashoffset: 0.28, opacity: 0 },
          { opacity: 0.88, offset: 0.32 },
          { strokeDashoffset: -1, opacity: 0 },
        ], { duration: 1290, delay: i * 90, easing: "ease-in-out" });
      });
      gust.querySelectorAll("use").forEach((petal, i) => {
        petal.animate([
          { transform: "translate(-160px, 44px) rotate(-25deg)", opacity: 0 },
          { opacity: 0.94, offset: 0.2 },
          { transform: "translate(220px, -80px) rotate(105deg) scaleY(.6)", offset: 0.55 },
          { opacity: 0.9, offset: 0.72 },
          { transform: "translate(595px, -40px) rotate(255deg)", opacity: 0 },
        ], { duration: 1580 + (i % 3) * 160, delay: i * 75, easing: "ease-in-out" });
      });
    }

    // Keep the original artwork at rest. A click can take off mid-lift.
    if (!launch && lift.current.getAnimations().length) return;
    const duration = launch ? 1800 : 1450;
    overlay.current.animate([{ opacity: 1 }, { opacity: 1 }], duration);
    if (!launch) {
      lift.current.animate([
        { transform: "none" },
        { transform: "translate(36px, -28px) rotate(-6deg)", offset: 0.36 },
        { transform: "translate(15px, -4px) rotate(3deg)", offset: 0.72 },
        { transform: "none" },
      ], { duration, easing: "ease-in-out" });
      return;
    }

    // Take off to the right, then glide back along the existing dotted route.
    plane.animate([
      { transform: "none", opacity: 1 },
      { transform: "translate(-28px, 12px) rotate(6deg)", offset: 0.1, easing: "ease-in" },
      { transform: "translate(306px, -141px) rotate(-7deg) scale(.86)", offset: 0.36 },
      { transform: "translate(705px, -206px) rotate(19deg) scale(.65)", opacity: 1, offset: 0.54 },
      { transform: "translate(705px, -206px)", opacity: 0, offset: 0.55 },
      { transform: "translate(-315px, 52px) rotate(28deg) scale(.58)", opacity: 0, offset: 0.56 },
      { transform: "translate(-146px, 27px) rotate(17deg) scale(.85)", opacity: 1, offset: 0.75, easing: "ease-out" },
      { transform: "none", opacity: 1 },
    ], duration);
    trail.current.animate([
      { strokeDashoffset: 1, opacity: 0.96, easing: "ease-in" },
      { strokeDashoffset: 0.55, offset: 0.45 },
      { strokeDashoffset: 0, opacity: 0.73, offset: 0.77 },
      { strokeDashoffset: 0, opacity: 0 },
    ], { delay: 180, duration: 1030 });
  }

  return (
    <button type="button" className="jl-flight" aria-label={t("放飞纸飞机")}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") play(false); }}
      onClick={() => play(true)}>
      <svg viewBox="0 0 1800 600" aria-hidden="true" fill="none">
        <defs>
          <linearGradient id="jl-air" gradientUnits="userSpaceOnUse" x1="1150" y1="200" x2="1180" y2="300">
            <stop stopColor="#1772f2" /><stop offset=".46" stopColor="#1878f4" />
            <stop offset=".72" stopColor="#1c7ffa" /><stop offset="1" stopColor="#2089fb" />
          </linearGradient>
          <linearGradient id="jl-wing" x2="25%" y2="100%">
            <stop stopColor="white" /><stop offset="1" stopColor="#bbdcff" />
          </linearGradient>
          <linearGradient id="jl-blossom" x2="0" y2="1">
            <stop stopColor="#fff7fb" /><stop offset="1" stopColor="#ff9fc1" />
          </linearGradient>
          <path id="jl-petal" fill="url(#jl-blossom)" d="M-18 8Q-12-9 8-11L10-7 17-11Q13 8-18 8" />
          <mask id="jl-flight-trace">
            <path ref={trail} d={route} pathLength="1" stroke="white" strokeWidth="9" strokeDasharray="1" opacity="0" />
          </mask>
        </defs>
        {/* Match the printed silhouette with a sky-colored backing and a movable folded plane. */}
        <g ref={overlay} opacity="0">
          <path d="M1107 240 1298 202 1199 289 1180 276 1139 291 1144 253Z"
            stroke="url(#jl-air)" strokeWidth="9" strokeLinejoin="round" fill="url(#jl-air)" />
          <path d={route} stroke="white" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 8"
            mask="url(#jl-flight-trace)" />
          <g transform="translate(1139 291)">
            <g ref={paper}>
              <g ref={lift} className="jl-flight-fold">
                <path fill="#60caff" d="M0 0 5-38 159-89Z" />
                <path fill="white" d="M-32-51 159-89 5-38Z" />
                <path fill="#a3cbff" d="M5-38 159-89 26-27 0 0Z" />
                <path fill="url(#jl-wing)" d="M26-27 159-89 60-2Z" />
                <path fill="white" fillOpacity=".65" d="M26-27 159-89 43-14Z" />
              </g>
            </g>
          </g>
        </g>
        <g ref={wind} strokeLinecap="round">
          {[
            "M560 237 C812 100 928 308 1009 176 C1050 103 897 173 1005 189 Q1093 204 1205 107",
            "M795 420 C1020 398 1030 478 1290 336 S1630 239 1800 141",
            "M1070 363 C1380 326 1330 117 1680 125",
          ].map((d) => <path key={d} d={d} pathLength="1" stroke="white" strokeWidth="3" strokeDasharray=".28 1" opacity="0" />)}
          {petals.map(([x, y, scale]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
              <use href="#jl-petal" opacity="0" />
            </g>
          ))}
        </g>
      </svg>
    </button>
  );
}
