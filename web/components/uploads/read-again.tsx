"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

// "Read again" for an upload that couldn't be read or never finished reading. Reads the stored files once more
// (up to 5 minutes for long PDFs), then reopens the page with the review to check. Nothing is saved until the member answers.
export function ReadAgainButton({ uploadId }: { uploadId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/uploads/${uploadId}`, { method: "PUT" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setError(body.error ?? "That didn't work. Try again in a minute."); return; }
      router.refresh();
    } catch {
      setError("No connection. Try again when you have signal.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid justify-items-center gap-2">
      <Button variant="primary" onClick={run} disabled={busy} aria-busy={busy}>{busy ? "Reading… long PDFs can take a few minutes" : "Read again"}</Button>
      {error && <p role="alert" className="text-[15px] text-muted">{error}</p>}
    </div>
  );
}
