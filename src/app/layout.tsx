import type { Metadata } from "next";
import { Suspense } from "react";
import Script from "next/script";
import "./globals.css";
import "./panels.css";
import "./themes.css";
import { displayBootScript } from "@/lib/display-boot";
import PopupPositioning from "@/components/popup-positioning";
import JapaneseDictionary from "@/components/japanese-dictionary";
import { DisplaySync } from "@/components/display-settings";
import {startupBootScript} from "@/lib/startup-check";
import StartupStatus from "@/components/startup-status";
import CloudAccountProvider from "@/components/cloud-account";
import AnalyticsObserver from "@/components/analytics-observer";

export const metadata: Metadata = {
  title: "JLPT Practice",
  description: "原创日语能力考试模拟练习",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head><script dangerouslySetInnerHTML={{ __html: displayBootScript }} /><script dangerouslySetInnerHTML={{__html: startupBootScript}} /></head>
      <body className="min-h-full flex flex-col">
        <Script src="/vendor/popover-polyfill-0.7.3.min.js" strategy="beforeInteractive" />
        <StartupStatus />
        <CloudAccountProvider>
          <Suspense fallback={null}><DisplaySync /></Suspense>
          <Suspense fallback={null}><AnalyticsObserver /></Suspense>
          <PopupPositioning />
          <JapaneseDictionary>{children}</JapaneseDictionary>
        </CloudAccountProvider>
      </body>
    </html>
  );
}
