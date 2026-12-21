"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, type ComponentProps } from "react";

export const V11Context = createContext(false);
export function useV11() {
  return useContext(V11Context);
}

// Prefix only routes rendered in both editions. Persisted links, assets
// and API requests continue to use the same addresses in both editions.
export function v11Path(href: string) {
  return /^\/(?:$|[?#]|(?:practice|history|favorites|settings|frequency|access)(?:$|[/?#]))/.test(href)
    ? "/v1.1" + (href === "/" ? "" : href)
    : href;
}

export function useStudyRouter() {
  const router = useRouter();
  const versioned = useV11();
  function push(...[href, options]: Parameters<typeof router.push>) {
    router.push(versioned ? v11Path(href) : href, options);
  }
  return { push };
}

export default function StudyLink({ href, ...props }: ComponentProps<typeof Link>) {
  const versioned = useV11();
  // Prefetching every linked paper and report in a long study feed can
  // exhaust the page request budget before the learner opens a question.
  return (
    <Link
      prefetch={versioned ? false : undefined}
      {...props}
      href={versioned && typeof href === "string" ? v11Path(href) : href}
    />
  );
}
