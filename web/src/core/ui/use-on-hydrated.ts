"use client";
import { useState } from "react";
import { useHydrated } from "@core/ui/use-hydrated";

// Runs `apply` once, on the first render after hydration (for example to restore a draft kept on the phone).
// Uses React's "adjust state while rendering" pattern, so nothing is set inside an effect.
export function useOnHydrated(apply: () => void): void {
  const hydrated = useHydrated();
  const [done, setDone] = useState(false);
  if (hydrated && !done) {
    setDone(true);
    apply();
  }
}
