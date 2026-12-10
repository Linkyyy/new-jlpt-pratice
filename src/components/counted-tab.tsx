"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";

interface CountedTabProps extends Omit<ComponentPropsWithoutRef<"button">, "children"> {
  label: string;
  count: number;
}

export default function CountedTab({ label, count, className, ...props }: CountedTabProps) {
  const tabRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const tab = tabRef.current, caption = labelRef.current, countElement = countRef.current;
    if (!tab || !caption || !countElement) return;

    const fitCount = () => {
      const labelWidth = caption.getBoundingClientRect().width;
      tab.style.setProperty("--tab-label-width", `${Math.ceil(labelWidth)}px`);
      const { paddingInlineStart, paddingInlineEnd, columnGap } = getComputedStyle(tab);
      const available = tab.clientWidth - parseFloat(paddingInlineStart) - parseFloat(paddingInlineEnd);
      const inlineWidth = labelWidth + parseFloat(columnGap) + countElement.getBoundingClientRect().width;
      tab.toggleAttribute("data-corner-count", inlineWidth > available + 0.5);
    };

    fitCount();
    const observer = new ResizeObserver(fitCount);
    observer.observe(tab);
    observer.observe(caption);
    observer.observe(countElement);
    return () => observer.disconnect();
  }, [label, count]);

  return <button type="button" {...props} ref={tabRef} className={`counted-tab${className ? ` ${className}` : ""}`}>
    <span ref={labelRef} className="counted-tab-label">{label}</span>{" "}
    <span ref={countRef} className="counted-tab-count">{count}</span>
  </button>;
}
