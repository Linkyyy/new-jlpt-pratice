"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { useI18n } from "@/lib/i18n";
import ActionLabel from "./action-label";
import { CloudAccountButton } from "./cloud-account";

const tabs = [
  { href: "/", label: "练习", icon: "practice" },
  { href: "/history", label: "数据", icon: "history" },
  { href: "/favorites", label: "收藏", icon: "favorites" },
  { href: "/settings", label: "设置", icon: "settings" },
] as const;

export default function MobilePrimaryNav() {
  const path = usePathname();
  const { t } = useI18n();
  const menuId = useId();
  const menu = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const activeTab = tabs.find(({ href }) => path === href || (href === "/settings" || href === "/history") && path.startsWith(`${href}/`));

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function closeOnDesktop() { if (desktop.matches) menu.current?.hidePopover?.(); }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  if (!activeTab) return null;

  return <div key={path} className="mobile-primary-nav">
    <button ref={trigger} type="button" className="mobile-nav-trigger" popoverTarget={menuId} aria-controls={menuId} aria-label={t("主导航")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 6h14M5 12h14M5 18h14" />
      </svg>
    </button>
    <nav ref={menu} id={menuId} popover="auto" className="mobile-nav-menu" aria-label={t("主导航")}>
      <p className="mobile-nav-brand text-sm font-bold tracking-widest text-indigo-600">JLPT Practice</p>
      {tabs.map(tab => <Link key={tab.href} href={tab.href} aria-current={activeTab === tab ? "page" : undefined} onClick={() => menu.current?.hidePopover?.()}>
        <ActionLabel icon={tab.icon} alwaysShowText>{t(tab.label)}</ActionLabel>
      </Link>)}
      <div className="mt-1 border-t border-slate-200 px-1.5 pt-2 pb-1">
        <CloudAccountButton className="w-full" beforeOpen={() => {
          menu.current?.hidePopover?.();
          trigger.current?.focus({ preventScroll: true });
        }} />
      </div>
    </nav>
  </div>;
}
