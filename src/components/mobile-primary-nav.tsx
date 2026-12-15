"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  const activeTab = tabs.find(({ href }) => path === href || (href === "/settings" || href === "/history") && path.startsWith(`${href}/`));
  if (!activeTab) return null;

  return <nav className="mobile-primary-nav" aria-label={t("主导航")}>
    {tabs.map(tab => <Link key={tab.href} href={tab.href} aria-current={activeTab === tab ? "page" : undefined}>
      <ActionLabel icon={tab.icon} alwaysShowText>{t(tab.label)}</ActionLabel>
    </Link>)}
  </nav>;
}
