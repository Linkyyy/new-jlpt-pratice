"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef } from "react";
import { useI18n } from "@/lib/i18n";
import ActionLabel from "./action-label";

const tabs = [
  { href: "/", label: "练习", icon: "practice" },
  { href: "/history", label: "学习记录", icon: "history" },
  { href: "/favorites", label: "我的收藏", icon: "favorites" },
  { href: "/settings", label: "设置", icon: "settings" },
] as const;

export default function MobilePrimaryNav() {
  const path = usePathname();
  const { t } = useI18n();
  const menuId = useId();
  const menu = useRef<HTMLElement>(null);
  const activeTab = tabs.find(({ href }) => path === href || (href === "/settings" || href === "/history") && path.startsWith(`${href}/`));
  if (!activeTab) return null;

  return <div key={path} className="mobile-primary-nav">
    <button type="button" className="mobile-nav-trigger" popoverTarget={menuId} aria-controls={menuId} aria-label={t("主导航")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 6h14M5 12h14M5 18h14" />
      </svg>
    </button>
    <nav ref={menu} id={menuId} popover="auto" className="mobile-nav-menu" aria-label={t("主导航")}>
      {tabs.map(tab => <Link key={tab.href} href={tab.href} aria-current={activeTab === tab ? "page" : undefined} onClick={() => menu.current?.hidePopover?.()}>
        <ActionLabel icon={tab.icon} alwaysShowText>{t(tab.label)}</ActionLabel>
      </Link>)}
    </nav>
  </div>;
}
