"use client";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import Link, { V11Context } from "@/components/v11-link";
import { CloudAccountButton } from "@/components/cloud-account";
import MobilePrimaryNav from "@/components/mobile-primary-nav";
import { useI18n } from "@/lib/i18n";
import { modeOptions } from "@/lib/display-config";
import { setDisplayMode, useDisplayPreferences } from "@/lib/display-preferences";
import { ModeIcon } from "./icons";

const tabs = (home: string) => [
  [home, "练习"],
  ["/favorites", "收藏复习"],
  ["/history", "学习数据"],
  ["/settings", "设置"],
] as const;
function PendingTab() {
  const { pending } = useLinkStatus();
  return pending ? <i className="jl-tab-progress" aria-hidden="true" /> : null;
}

function scrollToTop(event: { preventDefault(): void }) {
  if (window.location.search || window.location.hash) return;
  event.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
}

function ModeToggle() {
  const { t } = useI18n();
  const { design, modes } = useDisplayPreferences();
  const current = modeOptions.findIndex(([value]) => value === modes[design]);
  const [next, nextLabel] = modeOptions[(current + 1) % modeOptions.length];
  const label = t("当前为{0}模式，切换到{1}模式", { 0: t(modeOptions[current][1]), 1: t(nextLabel) });
  return (
    <button type="button" className="jl-theme" aria-label={label} title={label} onClick={() => setDisplayMode(next)}>
      {modeOptions.map(([value]) => (
        <span key={value} data-mode={value}>
          <ModeIcon mode={value} size={21} />
        </span>
      ))}
    </button>
  );
}

function Navigation({ route }: { route: string }) {
  const { t } = useI18n();
  const home = route === "/v1" ? route : "/";
  return (
    <header className="jl-top">
      <div className="jl-wrap jl-bar">
        <Link href={home} className="jl-logo" aria-label="JLPT Practice">
          <svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor" width="28" height="28">
            <path d="M1.8 13.2 29 2.7Q31 2 30 4L22.7 28q-.5 1.4-2 .5L12 21l-4 3.3 1-7.4 15-10L6.5 16l-4.8-1.3q-2-.6.1-1.5" />
          </svg>
          <span>
            JLPT <b>Practice</b>
          </span>
        </Link>
        <nav aria-label={t("主导航")}>
          {tabs(home).map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onNavigate={route === href ? scrollToTop : undefined}
              aria-current={route === href || route.startsWith(href + "/") ? "page" : undefined}
            >
              <span>{t(label)}</span>
              <PendingTab />
            </Link>
          ))}
        </nav>
        <div className="jl-actions">
          <ModeToggle />
          <CloudAccountButton className="jl-user" />
        </div>
      </div>
      <MobilePrimaryNav home={home} onReselect={scrollToTop} />
    </header>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const route = usePathname();
  const session = route === "/practice" || route === "/favorites/practice";
  const area = session
    ? "session"
    : route === "/" || route === "/v1"
      ? "home"
      : route.startsWith("/settings")
        ? "settings"
        : route === "/frequency" || route === "/access"
          ? "frequency"
          : "library";
  return (
    <V11Context value={true}>
      <div className={`jl11 jl11-${area}`}>
        {!session && <Navigation route={route} />}
        {children}
      </div>
    </V11Context>
  );
}
