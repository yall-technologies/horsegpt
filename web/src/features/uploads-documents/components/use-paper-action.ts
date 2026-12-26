"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import type { PaperResult } from "../actions/paper-actions";

/** Runs one change to a paper: busy while it runs, a plain sentence when it didn't work, and a fresh page when it did. */
export function usePaperAction() {
  const t = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const run = (change: () => Promise<PaperResult>, after?: () => void) => start(async () => {
    setProblem(null); setDone(false);
    const r = await change().catch((): PaperResult => ({ ok: false, why: "failed" }));
    if (!r.ok) return setProblem(t(`papers.why.${r.why}`));
    setDone(true);
    if (after) after(); else router.refresh();
  });
  return { busy, problem, done, run };
}
