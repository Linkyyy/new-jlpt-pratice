"use client";

import { useEffect, useEffectEvent, useState } from "react";

function secondsUntil(deadline: number) {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

export function useExamTimer(durationSeconds: number | null, onExpire: () => void, initialDeadline: number | null, initialStartedAt?: number) {
  const [deadline, setDeadline] = useState<number | null>(initialDeadline);
  const [startedAt, setStartedAt] = useState(initialStartedAt);
  const [remainingSeconds, setRemainingSeconds] = useState(() => initialDeadline === null ? durationSeconds ?? 0 : secondsUntil(initialDeadline));
  const expire = useEffectEvent(onExpire);

  useEffect(() => {
    if (deadline === null) return;
    const end = deadline;
    function updateTime() {
      const remaining = secondsUntil(end);
      setRemainingSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(interval);
        expire();
      }
    }
    const interval = window.setInterval(updateTime, 1000);
    updateTime();
    document.addEventListener("visibilitychange", updateTime);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", updateTime);
    };
  }, [deadline]);

  function start(limit = durationSeconds, startTime = Date.now()) {
    if (limit === null) {
      setStartedAt(startTime);
      setDeadline(null);
      setRemainingSeconds(0);
      return;
    }
    const end = startTime + limit * 1000;
    setRemainingSeconds(secondsUntil(end));
    setDeadline(end);
  }

  function stop(): number {
    const now = Date.now();
    if (durationSeconds === null) return Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000));
    const remaining = deadline === null ? remainingSeconds : secondsUntil(deadline);
    setRemainingSeconds(remaining);
    setDeadline(null);
    return Math.max(0, durationSeconds - remaining);
  }

  return { deadline, startedAt, remainingSeconds, start, stop };
}
