"use client";

import { useState, useSyncExternalStore } from "react";
import type { StudyAttempt } from "@/lib/study-store";
import { defaultPreferences, setUserPreferences } from "@/lib/user-preferences";

const query = "(max-width: 1023px)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function useQuestionFontSize(attempt: StudyAttempt, written: boolean) {
  const mobile = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
  const [desktopSize, setDesktopSize] = useState(attempt.fontSize);
  const defaultSize = defaultPreferences.practice.mobileFontSize;
  const [mobileSize, setMobileSize] = useState(attempt.mobileFontSize ?? defaultSize);
  const [passageSize, setPassageSize] = useState(attempt.mobilePassageFontSize);
  // Old attempts only have one mobile size. Respect an existing non-default choice.
  const readingSize = passageSize ?? (mobileSize === defaultSize ? 15 : mobileSize);
  return {
    mobile,
    fontSize: !mobile ? desktopSize : written ? readingSize : mobileSize,
    setFontSize: (value: number) => {
      if (!mobile) {
        setDesktopSize(value);
        setUserPreferences("practice", { fontSize: value });
      } else if (written) {
        setPassageSize(value);
        setUserPreferences("practice", { mobilePassageFontSize: value });
      } else {
        setMobileSize(value);
        setUserPreferences("practice", { mobileFontSize: value });
      }
    },
    savedFontSizes: { fontSize: desktopSize, mobileFontSize: mobileSize, mobilePassageFontSize: passageSize },
  };
}
