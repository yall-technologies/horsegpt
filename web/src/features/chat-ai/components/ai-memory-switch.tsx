"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { setAiMemory } from "../actions/set-ai-memory";

// On: the AI reads the member's notes with each question. Off: it doesn't, and the notes stay.
export function AiMemorySwitch({ on }: { on: boolean }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const flip = (next: boolean) => start(async () => setFailed(!(await setAiMemory(next).catch(() => ({ ok: undefined }))).ok));
  return (
    <div className="grid gap-1">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => flip(e.target.checked)} className="h-5 w-5 accent-teal" />
        <span className="font-semibold">{t("memory.use")}</span>
      </label>
      {failed && <p role="alert" className="error-box">{t("memory.failed")}</p>}
    </div>
  );
}
