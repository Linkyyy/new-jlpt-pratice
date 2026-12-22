"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { analyticsStorageChanged, batchInterval, flushAnalytics, trackClick, trackPage, trackSubmissions } from "@/lib/analytics-client";
import { featureKey, pageKey } from "@/lib/analytics-tracker";
import { subscribeSubmissions } from "@/lib/study-store";

export default function AnalyticsObserver() {
  const path = usePathname();
  const params = useSearchParams();
  const page = pageKey(path, params);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    // Query-only updates such as saving a new attempt ID or filtering do not count as visits.
    const current = page ? page + path : null;
    if (current !== previous.current && page) trackPage(page);
    previous.current = current;
  }, [path, page]);
  useEffect(() => {
    if (!page) { void flushAnalytics(); return; }
    const onAction = (event: Event) => {
      const feature = featureKey(event, page);
      if (feature) trackClick(feature);
    };
    document.addEventListener("click", onAction, true);
    document.addEventListener("change", onAction, true);
    return () => {
      document.removeEventListener("click", onAction, true);
      document.removeEventListener("change", onAction, true);
    };
  }, [page]);
  useEffect(() => {
    void flushAnalytics(false);
    const flush = () => { void flushAnalytics(); };
    const visibility = () => { if (document.hidden) flush(); };
    const unsubscribe = subscribeSubmissions(trackSubmissions);
    const timer = setInterval(flush, batchInterval);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", flush);
    window.addEventListener("storage", analyticsStorageChanged);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", flush);
      window.removeEventListener("storage", analyticsStorageChanged);
    };
  }, []);
  return null;
}
