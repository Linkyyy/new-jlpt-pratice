"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, type ComponentProps } from "react";

export const V11Context = createContext(false);
export function useV11() {
  return useContext(V11Context);
}

// Store one canonical URL for a study attempt. Add the classic prefix only
// during navigation, leaving assets, APIs and already-prefixed paths intact.
export function studyPath(href: string, modern: boolean) {
  if (modern || !/^\/(?:$|[?#]|(?:practice|history|favorites|settings|frequency|access)(?:$|[/?#]))/.test(href)) return href;
  return "/old" + href.replace(/^\/(?=$|[?#])/, "");
}

export function useStudyRouter() {
  const router = useRouter();
  const modern = useV11();
  function push(...[href, options]: Parameters<typeof router.push>) {
    router.push(studyPath(href, modern), options);
  }
  return { push };
}

export default function StudyLink({ href, ...props }: ComponentProps<typeof Link>) {
  const modern = useV11();
  // Avoid prefetching a paper for every item in a long study feed.
  return <Link prefetch={false} {...props}
    href={typeof href === "string" ? studyPath(href, modern) : href} />;
}
