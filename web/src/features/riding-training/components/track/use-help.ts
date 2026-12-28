"use client";
import { useCallback, useState, type RefObject } from "react";
import { safetyAlertAction } from "../../actions/safety-alert";
import type { FormResult } from "../../data/action-shared";
import type { Fix } from "../../domain/tracker-state";

/** Tells the people on the check-in that the rider needs help, with the last known place. */
export function useHelp(last: RefObject<Fix | null>) {
  const [sent, setSent] = useState<FormResult>(null);
  const ask = useCallback(async () => {
    const p = last.current;
    try { setSent(await safetyAlertAction(p?.lat ?? null, p?.lng ?? null)); } catch { setSent({ ok: false, message: "No signal: the alert didn't go out. If you're hurt, call 911." }); }
  }, [last]);
  const clear = useCallback(() => setSent(null), []);
  return { sent, ask, clear };
}
