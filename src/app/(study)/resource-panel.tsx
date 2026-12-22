"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { BankHelp, ToolLinks } from "@/components/home-resources";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./icons";
import "./resources.css";

const resources = [
  { icon: "help", title: "说明与帮助", Content: BankHelp },
  { icon: "tools", title: "更多的工具", Content: ToolLinks },
] as const;

// Keep the panel outside the responsive footer and settings navigation.
export function useResourcePanel(placement: "home" | "settings") {
  const { t } = useI18n();
  const id = `jl-resource-${useId()}`;
  const [resource, setResource] = useState<(typeof resources)[number] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dragStart = useRef<number | null>(null);

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel || !resource) return;
    panel.showModal();
    return () => panel.close();
  }, [resource]);

  const buttons = resources.map((item) => (
    <button data-feature={`tools.${item.icon}`}
      key={item.icon}
      type="button"
      aria-haspopup="dialog"
      aria-controls={id}
      onClick={(event) => {
        // Safari does not always focus a tapped button before showModal().
        event.currentTarget.focus({ preventScroll: true });
        // A second click can precede the previous dialog's queued close event.
        setResource({ ...item });
      }}
    >
      {placement === "settings" && <Icon name={item.icon} />}
      {t(item.title)}
      {placement === "settings" && <Icon name="next" size={17} />}
    </button>
  ));

  const panel = (
    <dialog
      id={id}
      ref={dialog}
      className="jl-resource mobile-drawer mobile-drawer-framed"
      data-centered
      aria-labelledby={`${id}-title`}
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
            <h2 id={`${id}-title`}>{t(resource.title)}</h2>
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
  );
  return { buttons, panel };
}
