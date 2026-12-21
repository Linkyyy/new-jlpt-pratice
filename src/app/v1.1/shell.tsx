"use client";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import Link, { V11Context } from "@/components/v11-link";
import { CloudAccountButton } from "@/components/cloud-account";
import { useI18n } from "@/lib/i18n";
import { setDisplayPreferences, useDisplayPreferences } from "@/lib/display-preferences";
import { Icon } from "./icons";

const tabs = [
  ["/", "练习", "home"],
  ["/favorites", "收藏复习", "bookmark"],
  ["/history", "学习数据", "chart"],
  ["/settings", "设置", "gear"],
] as const;
function Navigation({ route }: { route: string }) {
  const { t } = useI18n();
  const { theme } = useDisplayPreferences();
  const [previous, setPrevious] = useState(theme);
  function switchMode() {
    if (document.documentElement.dataset.theme === "dark") {
      setDisplayPreferences({ theme: previous === "dark" || previous === "system" ? "light" : previous });
    } else {
      setPrevious(theme);
      setDisplayPreferences({ theme: "dark" });
    }
  }
  return (
    <header className="jl-top">
      <div className="jl-wrap jl-bar">
        <Link href="/" className="jl-logo" aria-label="JLPT Practice">
          <svg width="41" height="40" viewBox="0 0 44 42" aria-hidden="true">
            <circle cx="25" cy="13" r="10.5" fill="#ff8648" />
            <path
              fill="var(--jl-card)"
              stroke="var(--jl-card)"
              strokeWidth="5"
              d="M3 14Q14 13 22 21Q30 13 41 14V34Q31 33 22 40Q13 33 3 34Z"
            />
            <path
              fill="currentColor"
              d="M2 14Q13 13 20.5 21V39Q12 33 2 34ZM42 14Q31 13 23.5 21V39Q32 33 42 34Z"
            />
            <path
              stroke="var(--jl-card)"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              d="M7 21Q12 21 16 24M7 26Q12 26 16 29"
            />
          </svg>
          <span>
            JLPT <b>Practice</b>
          </span>
        </Link>
        <nav aria-label={t("主导航")}>
          {tabs.map(([href, label, icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={route === href || route.startsWith(href + "/") ? "page" : undefined}
            >
              <Icon name={icon} />
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="jl-actions">
          <button type="button" className="jl-theme" onClick={switchMode}>
            <span title={t("夜间护眼")}>
              <Icon name="moon" size={21} />
              <span className="sr-only">{t("夜间护眼")}</span>
            </span>
            <span title={t("日间")}>
              <Icon name="sun" size={21} />
              <span className="sr-only">{t("日间")}</span>
            </span>
          </button>
          <CloudAccountButton className="jl-user" />
        </div>
      </div>
    </header>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const route = usePathname().replace(/^\/v1\.1/, "") || "/";
  const session = route === "/practice" || route === "/favorites/practice";
  const area = session
    ? "session"
    : route === "/"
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
