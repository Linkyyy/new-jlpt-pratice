import { Suspense, type ReactNode } from "react";
import MobilePrimaryNav from "@/components/mobile-primary-nav";

export const metadata = { robots: { index: false, follow: false } };

export default function ClassicLayout({ children }: { children: ReactNode }) {
  return <>
    <Suspense fallback={null}><MobilePrimaryNav /></Suspense>
    {children}
  </>;
}
