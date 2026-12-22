import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { DEFAULT_DESIGN, dayColorOptions, designOptions, modeOptions, type DayColor, type Design, type DisplayMode } from "@/lib/display-config";
import { setDayColor, setDisplayMode, setDisplayPreferences, useDisplayPreferences } from "@/lib/display-preferences";
import { useI18n } from "@/lib/i18n";
import { Icon, ModeIcon } from "../icons";
import "./appearance-settings.css";

function ProgressRing({ x, y, radius }: { x: number; y: number; radius: number }) {
  return (
    <g fill="none" strokeWidth="2.5">
      <circle cx={x} cy={y} r={radius} stroke="var(--line)" />
      <circle cx={x} cy={y} r={radius} stroke="currentColor" pathLength="100" strokeDasharray="40 60"
        strokeLinecap="round" transform={`rotate(-90 ${x} ${y})`} />
      <path d={`M${x - 4} ${y}h8`} stroke="var(--ink)" strokeLinecap="round" />
    </g>
  );
}

// Use the mode saved for each design so switching back has a predictable result.
function DesignPreview({ design, mode, dayColor }: { design: Design; mode: DisplayMode; dayColor: DayColor }) {
  return (
    <svg className="jl-appearance-preview" data-palette={mode} data-day-color={dayColor} aria-hidden="true" viewBox="0 0 128 78" fill="currentColor">
      {design === "1" && <>
        <rect x="10" y="11" width="38" height="5" rx="2" fill="var(--ink)" />
        <rect x="10" y="23" width="27" height="10" rx="3" />
        <ProgressRing x={101} y={22} radius={13} />
        {[44, 55, 66].map(y => (
          <g key={y} transform={`translate(10 ${y})`}>
            <rect width="6" height="6" rx="2" />
            <rect x="11" y="1" width="38" height="4" rx="2" fill="var(--line-strong)" />
            <rect x="92" y="1" width="16" height="4" rx="2" fill="var(--line)" />
          </g>
        ))}
      </>}
      {design === "7" && <>
        <rect x="49" y="7" width="30" height="4" rx="2" fill="var(--ink)" />
        <ProgressRing x={64} y={31} radius={13} />
        <rect x="44" y="50" width="40" height="10" rx="5" />
        {[23, 47, 71, 95].map(x => <rect key={x} x={x} y="67" width="10" height="4" rx="2" fill="var(--line-strong)" />)}
      </>}
      {design === "2" && <>
        <rect width="128" height="45" fill="currentColor" opacity=".11" />
        <path d="m48 45 41-27 6-1 33 20v8Z" opacity=".24" />
        <path d="m76 27 13-9 6-1 16 10-13-3 1 4-8-5-9 6 2-5Z" fill="var(--surface)" />
        <path d="m39 26q12 0 22-9" stroke="currentColor" strokeDasharray="2 2" fill="none" />
        <path d="m60 12 14-6-5 13-3-5 5-6-7 5Z" />
        {[16, 44, 72, 100].map(x => <rect key={x} x={x} y="62" width="12" height="10" rx="3" opacity=".68" />)}
      </>}
      {design === "10" && <>
        <image href="/v1.1/tokyo.webp" width="128" height="45" preserveAspectRatio="xMidYMid slice" />
        <path d="M12 63h46v9H12zM70 63h46v9H70z" opacity=".16" />
        <path d="M15 65h5v5h-5zM73 65h5v5h-5z" />
      </>}
      {(design === "2" || design === "10") && <>
        <rect x="10" y="12" width="36" height="5" rx="2" fill={design === "10" ? "white" : "var(--ink)"} />
        <rect x="10" y="25" width="25" height="10" rx="4" fill={design === "10" ? "white" : "currentColor"} />
        <rect x="10" y="50" width="108" height="7" rx="3.5" fill="var(--line)" />
        <rect x="32" y="50" width="21" height="7" rx="3.5" />
      </>}
    </svg>
  );
}

export default function AppearanceSettings() {
  const { t } = useI18n();
  const { design, modes, dayColors } = useDisplayPreferences();
  const [expanded, setExpanded] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const section = useRef<HTMLDivElement>(null);
  const id = useId();
  const themeLabel = designOptions.find(([value]) => value === design)?.[1];
  const modeLabel = modeOptions.find(([value]) => value === modes[design])?.[1];
  const colorIndex = dayColorOptions.findIndex(([color]) => color === dayColors[design]);
  const colorLabel = t(dayColorOptions[colorIndex][1]);

  // Next keeps hidden routes mounted. Only the color and theme should persist.
  useLayoutEffect(() => () => setExpanded(false), []);

  useEffect(() => {
    if (!expanded) return;
    // Use the page's bottom scroll padding to keep the choices above the floating menu.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" });
  }, [expanded]);

  return (
    <div ref={section}>
      <button
        type="button"
        className="jl-appearance-toggle"
        aria-controls={`${id}-appearance`}
        aria-expanded={expanded}
        onClick={() => setExpanded(open => !open)}
      >
        <Icon name="palette" size={22} />
        <span>
          <strong>{t("主题与配色")}</strong>
          <small>{t(themeLabel)} · {t(modeLabel)}{modes[design] === "light" && ` · ${colorLabel}`}</small>
        </span>
        <Icon name="down" />
      </button>
      <div className="jl-appearance" id={`${id}-appearance`}>
        <fieldset data-appearance="design">
          <legend>{t("主题")}</legend>
          <div className="jl-appearance-designs">
            {designOptions.map(([value, label]) => (
              <label key={value}>
                <input type="radio" data-feature="settings.design" name={`${id}-design`} className="sr-only" value={value}
                  checked={design === value} onChange={() => setStorageError(!setDisplayPreferences({ design: value }))} />
                <span className="jl-appearance-card">
                  <DesignPreview design={value} mode={modes[value]} dayColor={dayColors[value]} />
                  <span className="jl-appearance-caption">
                    <strong>{t(label)}</strong>
                    {value === DEFAULT_DESIGN && <small>{t("默认")}</small>}
                  </span>
                  <span className="jl-appearance-check"><Icon name="check" size={15} /></span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset data-appearance="mode" aria-describedby={`${id}-note`}>
          <legend>{t("显示模式")}</legend>
          <div className="jl-appearance-modes">
            {modeOptions.map(([value, label]) => (
              <label key={value}>
                <input type="radio" data-feature="settings.mode" name={`${id}-mode`} className="sr-only" value={value}
                  checked={modes[design] === value} onChange={() => setStorageError(!setDisplayMode(value))} />
                <span className="jl-appearance-mode">
                  <ModeIcon mode={value} />
                  {t(label)}
                </span>
              </label>
            ))}
          </div>
          <div className="jl-day-colors">
            <label htmlFor={`${id}-day-color`}>{t("日间配色")}</label>
            <div className="jl-day-slider">
              <input
                id={`${id}-day-color`}
                type="range"
                data-feature="settings.color"
                min={1}
                max={dayColorOptions.length}
                step={1}
                value={colorIndex + 1}
                aria-valuetext={colorLabel}
                aria-describedby={`${id}-note`}
                onChange={event => setStorageError(!setDayColor(dayColorOptions[event.currentTarget.valueAsNumber - 1][0]))}
              />
              <div className="jl-day-track" aria-hidden="true">
                <span data-palette="light" data-day-color={dayColors[design]}
                  style={{ width: `${colorIndex / (dayColorOptions.length - 1) * 100}%` }} />
              </div>
              {dayColorOptions.map(([value, label], index) => (
                <span key={value} aria-hidden="true" className="jl-day-stop" data-selected={index === colorIndex}>
                  <i data-palette="light" data-day-color={value} />
                  {t(label)}
                </span>
              ))}
            </div>
          </div>
          <p id={`${id}-note`} className="jl-appearance-note">
            {modes[design] === "light" ? t("各主题单独保存模式和配色。") : t("切回日间后，所选配色生效。")}
          </p>
        </fieldset>
        {storageError && <p role="status" className="mt-2 text-xs text-amber-800">{t("当前设置已生效，但浏览器未允许保存。")}</p>}
      </div>
    </div>
  );
}
