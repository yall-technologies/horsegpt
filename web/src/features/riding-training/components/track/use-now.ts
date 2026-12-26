"use client";
import { useEffect, useState } from "react";
import { MS_PER_SECOND } from "@core/config/units";

/** The time, once a second while on. */
export function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), MS_PER_SECOND);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [on]);
  return now;
}
