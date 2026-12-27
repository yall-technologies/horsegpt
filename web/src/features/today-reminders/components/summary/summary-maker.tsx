"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { writeSummaryAction } from "../../actions/write-summary";
import type { SummaryLine } from "../../domain/summary-check";
import { SummaryCard } from "./summary-card";

const ask = () => writeSummaryAction().catch(() => null);

/** Asks for today's summary once when there isn't one yet, and again on a tap while tries are left. No answer: it goes away and Today stays as it was. */
export function SummaryMaker({ saved, canAgain }: { saved: SummaryLine[]; canAgain: boolean }) {
  const [lines, setLines] = useState(saved);
  const [busy, setBusy] = useState(!saved.length);
  const [missed, setMissed] = useState(false);
  const asked = useRef(saved.length > 0);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask().then((r) => { setLines(r ?? []); setBusy(false); });
  }, []);
  const again = async () => {
    setBusy(true); setMissed(false);
    const r = await ask();
    if (r) setLines(r); else setMissed(true);
    setBusy(false);
  };
  if (!lines.length) return busy ? <p role="status" className="mb-6 rounded-[16px] border border-line bg-card p-4 text-muted">Reading your day...</p> : null;
  return (
    <SummaryCard lines={lines}>
      {missed ? <p role="status" className="text-[15px] text-muted">No new summary right now.</p>
        : canAgain && <Button size="sm" variant="ghost" icon="retry" disabled={busy} onClick={again}>{busy ? "Writing..." : "Write it again"}</Button>}
    </SummaryCard>
  );
}
