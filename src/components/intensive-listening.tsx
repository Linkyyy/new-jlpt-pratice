"use client";

import { useI18n } from "@/lib/i18n";
import { useListeningTranscript } from "./listening-player";

export default function IntensiveListening() {
  const { t } = useI18n();
  const transcript = useListeningTranscript();
  if (!transcript) return null;
  return <section aria-label={t("逐句精听")} tabIndex={-1} data-pen-control className="listening-inline">
    {transcript}
  </section>;
}
