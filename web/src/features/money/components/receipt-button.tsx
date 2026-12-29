"use client";
import { useId, useState, useTransition } from "react";
import { saveReceiptPathAction } from "../actions/save-receipt";
import { FILES } from "../config/books-limits";
import type { Result } from "../domain/form";
import { Note } from "@/components/riding/dialog";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";

const BASE36 = 36;
const SAFE_NAME = -60;

// Attach a receipt photo or PDF to an expense. On a phone the file box offers the camera.
export function ReceiptAttach({ id, label }: { id: string; label: string }) {
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const inp = useId();
  return (
    <span className="grid gap-1">
      <label htmlFor={inp} className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-teal underline">{pending ? "Saving..." : "Add receipt"}<span className="sr-only"> for {label}</span></label>
      <input id={inp} type="file" accept="image/*,application/pdf" className="sr-only" disabled={pending}
        onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (!f) return;
          if (!(f.type.startsWith("image/") || f.type === "application/pdf")) { setResult({ ok: false, message: "A receipt can be a photo or a PDF." }); return; }
          if (f.size > FILES.maxBytes) { setResult({ ok: false, message: "That file is too big. Keep receipts under 15 MB." }); return; }
          start(async () => {
            try {
              const sb = supabaseBrowser();
              const { data: u } = await sb.auth.getUser();
              if (!u.user) { setResult({ ok: false, message: "Sign in again to save." }); return; }
              const path = `${u.user.id}/receipts/${id}-${Date.now().toString(BASE36)}-${f.name.replace(/[^\w.-]+/g, "_").slice(SAFE_NAME)}`;
              const up = await sb.storage.from("records").upload(path, await withoutLocation(f), { contentType: f.type, upsert: false });
              if (up.error) { setResult({ ok: false, message: "The receipt didn't upload. Check your signal and try again." }); return; }
              const sent = new FormData();
              sent.set("id", id);
              sent.set("path", path);
              setResult(await saveReceiptPathAction(sent));
            } catch { setResult({ ok: false, message: "No signal. The receipt wasn't saved." }); }
          }); }} />
      {result && !result.ok && <Note r={result} />}
    </span>
  );
}
