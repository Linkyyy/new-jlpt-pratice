"use client";

import { useEffect, useEffectEvent, useState } from "react";

export function useExamTimer(durationSeconds: number | null, onExpire: () => void, initialDeadline: number | null, initialStartedAt?: number) {
  const [deadline, setDeadline] = useState<number | null>(initialDeadline);
  const [startedAt, setStartedAt] = useState(initialStartedAt);
  const [remainingSeconds, setRemainingSeconds] = useState(() => initialDeadline === null ? durationSeconds ?? 0 : Math.max(0, Math.ceil((initialDeadline - Date.now()) / 1000)));
  const expire = useEffectEvent(onExpire);

  useEffect(() => {
    if (deadline === null) return;
    function updateTime() {
      const remaining = Math.max(0, Math.ceil(((deadline ?? 0) - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining === 0) expire();
    }
    updateTime();
    const interval = window.setInterval(updateTime, 1000);
    document.addEventListener("visibilitychange", updateTime);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", updateTime);
    };
  }, [deadline]);

  function start() {
    const now = Date.now();
    if (durationSeconds === null) {
      setStartedAt(now);
      return;
    }
    setRemainingSeconds(durationSeconds);
    setDeadline(now + durationSeconds * 1000);
  }

  function stop(): number {
    const now = Date.now();
    if (durationSeconds === null) return Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000));
    const remaining = deadline === null ? remainingSeconds : Math.max(0, Math.ceil((deadline - now) / 1000));
    setRemainingSeconds(remaining);
    setDeadline(null);
    return Math.max(0, durationSeconds - remaining);
  }

  return { deadline, startedAt, remainingSeconds, start, stop };
}
