"use client";

import { useI18n } from "@/lib/i18n";
import SettingsPage from "../settings-page";

const toolLinks = [
  { label: "题库词频统计", href: "https://new-jlpt-pratice.applicat.cloud/frequency" },
  { label: "PasteBoard Plus", href: "https://pasteboard-plus.applicat.cloud/" },
  { label: "手书", href: "https://tekaku-website.applicat.cloud/" },
  { label: "Pastepin", href: "https://pastepin.applicat.cloud/" },
];

export default function Page() {
  const { t } = useI18n();
  return <SettingsPage title="更多工具" subpage>
    <ul className="divide-y divide-slate-200">
      {toolLinks.map(({ label, href }) => (
        <li key={href}><a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">
          {t(label)} <span aria-hidden="true">↗</span>
        </a></li>
      ))}
    </ul>
  </SettingsPage>;
}
