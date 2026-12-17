"use client";
import { useState } from "react";
import type { Extraction, Proposal } from "@/lib/extract/core";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { UploadReviewPage } from "./review-page";

// An upload that couldn't be read, or never finished reading: "Read again" reads the stored files once more (up to 5 minutes
// for long PDFs) and opens the review right here. Nothing is saved to a horse until the member answers the checks.
export function ReadAgain({ uploadId, note, title, body }: { uploadId: string; note: string | null; title: string; body: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<{ proposal: Proposal; extractions: Extraction[] } | null>(null);
  async function run() {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/uploads/${uploadId}`, { method: "PUT" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.proposal) { setError(data.error ?? "That didn't work. Try again in a minute."); return; }
      setReady({ proposal: data.proposal as Proposal, extractions: (data.extractions ?? []) as Extraction[] });
    } catch {
      setError("No connection. Try again when you have signal.");
    } finally {
      setBusy(false);
    }
  }
  if (ready) return <UploadReviewPage uploadId={uploadId} proposal={ready.proposal} files={ready.proposal.files} note={note} extractions={ready.extractions} />;
  return (
    <EmptyState className="mt-4" icon="doc" title={title} body={body}>
      <div className="grid justify-items-center gap-2">
        <Button variant="primary" onClick={run} disabled={busy} aria-busy={busy}>{busy ? "Reading… long PDFs can take a few minutes" : "Read again"}</Button>
        {error && <p role="alert" className="text-[15px] text-muted">{error}</p>}
      </div>
    </EmptyState>
  );
}
