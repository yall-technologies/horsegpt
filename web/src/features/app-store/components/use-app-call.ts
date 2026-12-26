"use client";
import { useCallback, useState, useTransition } from "react";
import type { AppCallResult } from "../services/app-call";

/** Runs one save, holds what went wrong in plain words, and says when it is busy. */
export function useAppCall() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = useCallback(<T,>(call: () => Promise<AppCallResult<T>>, done?: (data: T) => void) => {
    setError(null);
    start(async () => {
      try {
        const r = await call();
        if (r.ok) done?.(r.data);
        else setError(r.error);
      } catch { setError("You seem to be offline. Nothing was saved."); }
    });
  }, []);
  return { error, busy, run, setError };
}
