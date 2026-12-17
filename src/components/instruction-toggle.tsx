"use client";

import { useI18n } from "@/lib/i18n";

export interface InstructionControl {
  open: boolean;
  onToggle: () => void;
}

export default function InstructionToggle({ open, onToggle, iconOnly = false }: InstructionControl & { iconOnly?: boolean }) {
  const { t } = useI18n();
  const label = t("题型说明");
  return <button type="button" className={`instruction-toggle rounded-full focus-visible:outline-2 focus-visible:outline-indigo-600 lg:hidden${iconOnly ? " instruction-icon" : ""}`}
    onClick={onToggle} aria-expanded={open} aria-label={label} title={label}>
    <svg className="instruction-info" aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="10" cy="10" r="8" /><path d="M10 6v5m0 2.5v.2" />
    </svg>
    {!iconOnly && <>
      <span>{label}</span>
      <svg className="instruction-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </>}
  </button>;
}
