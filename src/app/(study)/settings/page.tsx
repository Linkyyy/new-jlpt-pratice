"use client";

import { useEffect, useRef, useState } from "react";
import ClassicLink from "next/link";
import { BankHelp, ToolLinks } from "@/components/home-resources";
import { AppPreferenceFields } from "@/components/display-settings";
import { CloudAccountButton } from "@/components/cloud-account";
import { LibraryIcon } from "@/components/library-art";
import { useI18n } from "@/lib/i18n";
import { useDisplayPreferences } from "@/lib/display-preferences";
import { themeOptions } from "@/lib/display-config";
import { Icon } from "../icons";
import "./resources.css";

const resources = [
  { icon: "help", title: "说明与帮助", Content: BankHelp },
  { icon: "tools", title: "更多的工具", Content: ToolLinks },
] as const;

export default function Settings() {
  const { t } = useI18n();
  const { theme, locale } = useDisplayPreferences();
  const [expanded, setExpanded] = useState(false);
  const [resource, setResource] = useState<(typeof resources)[number] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dragStart = useRef<number | null>(null);
  const themeLabel = themeOptions.find(([value]) => value === theme)?.[1];
  const language = { zh: "中文", ja: "日本語", en: "English" }[locale];

  useEffect(() => {
    const panel = dialog.current;
    if (!panel || !resource) return;
    panel.showModal();
    return () => panel.close();
  }, [resource]);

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
            {resources.map((item) => (
              <button
                key={item.icon}
                type="button"
                aria-haspopup="dialog"
                aria-controls="jl-resource-panel"
                onClick={(event) => {
                  // Safari does not always focus a tapped button before showModal().
                  event.currentTarget.focus({ preventScroll: true });
                  setResource(item);
                }}
              >
                <Icon name={item.icon} />
                {t(item.title)}
                <Icon name="next" size={17} />
              </button>
            ))}
            <ClassicLink href="/old" prefetch={false}>
              <Icon name="back" />
              {t("返回旧版")}
              <Icon name="external" size={17} />
            </ClassicLink>
          </nav>
        </aside>
      </div>
      <dialog
        id="jl-resource-panel"
        ref={dialog}
        className="jl-resource mobile-drawer mobile-drawer-framed"
        data-centered
        aria-labelledby="jl-resource-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={(event) => {
          if (!event.currentTarget.open) setResource(null);
        }}
      >
        {resource && (
          <>
            <header
              onPointerDown={(event) => {
                if (event.pointerType !== "touch" || !event.isPrimary || (event.target as Element).closest("button")) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragStart.current = event.clientY;
              }}
              onPointerCancel={() => { dragStart.current = null; }}
              onPointerUp={(event) => {
                if (dragStart.current !== null && event.clientY - dragStart.current > 64) dialog.current?.close();
                dragStart.current = null;
              }}
            >
              <Icon name={resource.icon} size={23} />
              <h2 id="jl-resource-title">{t(resource.title)}</h2>
              <button type="button" aria-label={t("关闭")} onClick={() => dialog.current?.close()}>
                <Icon name="close" />
              </button>
            </header>
            <div className="jl-resource-body">
              <resource.Content />
            </div>
          </>
        )}
      </dialog>
    </main>
  );
}
