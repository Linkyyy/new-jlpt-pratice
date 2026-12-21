"use client";

import { useState } from "react";
import ClassicLink from "next/link";
import Link from "@/components/v11-link";
import { AppPreferenceFields } from "@/components/display-settings";
import { CloudAccountButton } from "@/components/cloud-account";
import { LibraryIcon } from "@/components/library-art";
import { useI18n } from "@/lib/i18n";
import { useDisplayPreferences } from "@/lib/display-preferences";
import { themeOptions } from "@/lib/display-config";
import { Icon } from "../icons";

export default function Settings() {
  const { t } = useI18n();
  const { theme, locale } = useDisplayPreferences();
  const [expanded, setExpanded] = useState(false);
  const themeLabel = themeOptions.find(([value]) => value === theme)?.[1];
  const language = { zh: "中文", ja: "日本語", en: "English" }[locale];

  return (
    <main className="jl-wrap jl-preferences">
      <h1>{t("设置")}</h1>
      <div className="jl-config">
        <section>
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
              <small>{themeLabel && t(themeLabel)} · {language}</small>
            </span>
            <Icon name="down" />
          </button>
          <div id="jl-pref-fields">
            <AppPreferenceFields />
          </div>
        </section>
        <aside>
          <div className="jl-backup-card">
            <h2><LibraryIcon symbol="cloud" />{t("云备份")}</h2>
            <p>{t("进度与收藏保存在当前浏览器，登录后可手动备份。")}</p>
            <CloudAccountButton className="jl-user" />
          </div>
          <nav>
            <Link href="/settings/help">
              <Icon name="help" />
              {t("说明与帮助")}
              <Icon name="next" size={17} />
            </Link>
            <Link href="/settings/tools">
              <Icon name="tools" />
              {t("更多的工具")}
              <Icon name="next" size={17} />
            </Link>
            <ClassicLink href="/old" prefetch={false}>
              <Icon name="back" />
              {t("返回旧版")}
              <Icon name="external" size={17} />
            </ClassicLink>
          </nav>
        </aside>
      </div>
    </main>
  );
}
