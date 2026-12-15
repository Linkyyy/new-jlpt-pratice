"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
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
  const menu = useRef<HTMLDialogElement>(null);
  const activeTab = tabs.find(({ href }) => path === href || (href === "/settings" || href === "/history") && path.startsWith(`${href}/`));

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function closeOnDesktop() { if (desktop.matches) menu.current?.close(); }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  if (!activeTab) return null;

  return <div key={path} className="mobile-primary-nav">
    <button type="button" className="mobile-nav-trigger" aria-haspopup="dialog" aria-controls={menuId} aria-label={t("主导航")} onClick={() => menu.current?.showModal()}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M5 6h14M5 12h14M5 18h14" />
      </svg>
    </button>
    <dialog ref={menu} id={menuId} className="mobile-nav-menu mobile-drawer" aria-labelledby={`${menuId}-title`} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientY < bounds.top || event.clientX < bounds.left || event.clientX > bounds.right) event.currentTarget.close();
    }}>
      <header className="mobile-nav-heading">
        <h2 id={`${menuId}-title`} className="font-bold">{t("主导航")}</h2>
        <button type="button" autoFocus aria-label={t("关闭")} className="settings-toggle" onClick={() => menu.current?.close()}>×</button>
      </header>
      <nav aria-labelledby={`${menuId}-title`}>
        {tabs.map(tab => <Link key={tab.href} href={tab.href} aria-current={activeTab === tab ? "page" : undefined} onClick={() => menu.current?.close()}>
          <ActionLabel icon={tab.icon} alwaysShowText>{t(tab.label)}</ActionLabel>
        </Link>)}
      </nav>
    </dialog>
  </div>;
}
