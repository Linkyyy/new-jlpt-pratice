"use client";

import { useState } from "react";
import ClassicLink from "next/link";
import { useResourcePanel } from "../resource-panel";
import { AppPreferenceFields } from "@/components/display-settings";
import { CloudSyncCard } from "@/components/cloud-account";
import AnalyticsPreference from "@/components/analytics-preference";
import { useI18n } from "@/lib/i18n";
import { useDisplayPreferences } from "@/lib/display-preferences";
import { Icon } from "../icons";
import AppearanceSettings from "./appearance-settings";

export default function Settings() {
  const { t } = useI18n();
  const { locale } = useDisplayPreferences();
  const [expanded, setExpanded] = useState(false);
  const resources = useResourcePanel("settings");
  const language = { zh: "中文", ja: "日本語", en: "English" }[locale];

  return (
    <main className="jl-wrap jl-preferences">
      <h1>{t("设置")}</h1>
      <div className="jl-config">
        <section>
          <AppearanceSettings />
          <button
            type="button"
            className="jl-pref-toggle"
            aria-controls="jl-pref-fields"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <Icon name="gear" size={22} />
            <span>
              <strong>{t("学习偏好")}</strong>
              <small>{t("界面语言")} · {language}</small>
            </span>
            <Icon name="down" />
          </button>
          <div id="jl-pref-fields">
            <AppPreferenceFields />
          </div>
        </section>
        <aside>
          <CloudSyncCard />
          <AnalyticsPreference />
          <nav>
            {resources.buttons}
            <ClassicLink href="/old" prefetch={false}>
              <Icon name="back" />
              {t("返回旧版")}
              <Icon name="external" size={17} />
            </ClassicLink>
          </nav>
        </aside>
      </div>
      {resources.panel}
    </main>
  );
}
