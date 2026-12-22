"use client";

import Link, { useV11 } from "./v11-link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, type ComponentProps } from "react";
import { useI18n } from "@/lib/i18n";
import ActionLabel from "./action-label";
import { CloudAccountButton } from "./cloud-account";
import { MenuMark, MobileNavArt } from "./mobile-nav-art";

export default function MobilePrimaryNav({ home = "/", onReselect }: {
  home?: string;
  onReselect?: ComponentProps<typeof Link>["onNavigate"];
}) {
  const modern = useV11();
  const path = usePathname().replace(/^\/old(?=\/|$)/, "") || "/";
  const { t } = useI18n();
  const menuId = useId();
  const menu = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const tabs = [
    { href: home, label: "练习", icon: "practice" },
    { href: "/history", label: "数据", icon: "history" },
    { href: "/favorites", label: "收藏", icon: "favorites" },
    { href: "/settings", label: "设置", icon: "settings" },
  ] as const;
  const activeTab = tabs.find(({ href }) => path === href || (href === "/settings" || href === "/history") && path.startsWith(`${href}/`));

  useEffect(() => {
    const button = trigger.current;
    if (!button) return;
    const mobile = window.matchMedia(modern ? "(max-width: 840px)" : "(max-width: 1023px)");
    let anchor = window.scrollY;
    const onScroll = () => {
      // Ignore elastic overscroll and small reversals while coasting to a stop.
      const root = document.documentElement;
      const y = Math.max(0, Math.min(window.scrollY, root.scrollHeight - root.clientHeight));
      const docked = button.hasAttribute("data-docked");
      if (docked) {
        anchor = Math.max(anchor, y);
        if (y > 8 && anchor - y < 12) return;
      } else {
        anchor = Math.min(anchor, y);
        if (y - anchor < 12) return;
      }
      anchor = y;
      button.toggleAttribute("data-docked", !docked);
    };
    const onViewportChange = () => {
      anchor = window.scrollY;
      button.removeAttribute("data-docked");
      if (!mobile.matches) {
        window.removeEventListener("scroll", onScroll);
        menu.current?.hidePopover?.();
      } else {
        window.addEventListener("scroll", onScroll, { passive: true });
      }
    };
    onViewportChange();
    mobile.addEventListener("change", onViewportChange);
    return () => {
      window.removeEventListener("scroll", onScroll);
      mobile.removeEventListener("change", onViewportChange);
    };
  }, [modern, path]);

  // The study shell also provides navigation on pages without a tab, such as /frequency.
  if (!modern && !activeTab) return null;

  return <div key={path} className="mobile-primary-nav">
    <button ref={trigger} type="button" className="mobile-nav-trigger" popoverTarget={menuId} aria-controls={menuId} aria-label={t("主导航")}>
      {modern ? <MenuMark /> : <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 6h14" />
        <path d="M5 12h14" />
        <path d="M5 18h14" />
      </svg>}
    </button>
    <nav ref={menu} id={menuId} popover="auto" className="mobile-nav-menu" aria-label={t("主导航")}>
      {!modern && <p className="mobile-nav-brand text-sm font-bold tracking-widest text-indigo-600">JLPT Practice</p>}
      {tabs.map(tab => <Link key={tab.href} href={tab.href} className="mobile-nav-item"
        data-section={modern ? tab.icon : undefined}
        aria-current={activeTab === tab ? "page" : undefined}
        onNavigate={path === tab.href ? onReselect : undefined}
        onClick={() => menu.current?.hidePopover?.()}>
        {modern ? <>
          <MobileNavArt name={tab.icon} />
          <span>{t(tab.label)}</span>
          {activeTab === tab && <svg aria-hidden="true" className="jl-menu-check" viewBox="0 0 16 16" width="16" height="16">
            <path d="m4.5 8 2.3 2.4 4.9-5" stroke="currentColor" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>}
        </> : <ActionLabel icon={tab.icon} alwaysShowText>{t(tab.label)}</ActionLabel>}
      </Link>)}
      <CloudAccountButton className="mobile-nav-item" icon={modern ? <MobileNavArt name="account" /> : undefined} beforeOpen={() => {
        menu.current?.hidePopover?.();
        trigger.current?.focus({ preventScroll: true });
      }} />
    </nav>
  </div>;
}
