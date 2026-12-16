"use client";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

// A plain multipart form (posts to a route) that shows "Reading…" while the page waits for the answer.
export function BusyForm({ action, children, submit, busyText }: { action: string; children: ReactNode; submit: string; busyText: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <form action={action} method="post" encType="multipart/form-data" className="grid gap-4" onSubmit={() => setBusy(true)}>
      {children}
      <Button type="submit" variant="primary" icon="file" disabled={busy} aria-busy={busy} className="justify-self-start">{busy ? busyText : submit}</Button>
      {busy && <p role="status" className="text-[15.5px]">{busyText} This can take up to a minute.</p>}
    </form>
  );
}
