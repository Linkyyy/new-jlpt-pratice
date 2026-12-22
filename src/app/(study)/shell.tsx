"use client";
import Image from "next/image";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import Link, { V11Context } from "@/components/v11-link";
import { CloudAccountButton } from "@/components/cloud-account";
import MobilePrimaryNav from "@/components/mobile-primary-nav";
import { useI18n } from "@/lib/i18n";
import { setDisplayPreferences, useDisplayPreferences } from "@/lib/display-preferences";
import { Icon } from "./icons";

const tabs = (home: string) => [
  [home, "练习", "home"],
  ["/favorites", "收藏复习", "bookmark"],
  ["/history", "学习数据", "chart"],
  ["/settings", "设置", "gear"],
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

function Navigation({ route }: { route: string }) {
  const { t } = useI18n();
  const { theme } = useDisplayPreferences();
  const home = route === "/v1" ? route : "/";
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
        <Link href={home} className="jl-logo" aria-label="JLPT Practice">
          <Image src="/v1.1/flight.svg" width={42} height={42} alt="" unoptimized />
          <span>
            JLPT <b>Practice</b>
          </span>
        </Link>
        <nav aria-label={t("主导航")}>
          {tabs(home).map(([href, label, icon]) => (
            <Link
              key={href}
              href={href}
              onNavigate={route === href ? scrollToTop : undefined}
              aria-current={route === href || route.startsWith(href + "/") ? "page" : undefined}
            >
              <Icon name={icon} />
              <span>{t(label)}</span>
              <PendingTab />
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
