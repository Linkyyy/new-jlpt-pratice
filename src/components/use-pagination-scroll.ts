"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

export function usePaginationScroll(
  results: RefObject<HTMLElement | null>,
  displayedPage: number | undefined,
  onPageChange: (page: number) => void,
) {
  const requestedPage = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (displayedPage === undefined || requestedPage.current === null) return;
    const targetPage = requestedPage.current;
    requestedPage.current = null;
    if (displayedPage !== targetPage) return;

    const lists = results.current?.querySelectorAll<HTMLElement>("[data-page-results]");
    const list = [...(lists ?? [])].find(element => element.getClientRects().length > 0);
    list?.focus({ preventScroll: true });
    list?.scrollIntoView({ block: "start", inline: "nearest" });
  }, [displayedPage, results]);

  return (page: number) => {
    requestedPage.current = page;
    onPageChange(page);
  };
}
