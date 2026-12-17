"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeHorseFileAction } from "@/app/(app)/horses/[id]/file-actions";

// "Remove" on a horse's file: asks once, then takes the file off this horse. The file stays in Uploads (archive, not delete).
export function RemoveFileButton({ uploadId, horseRef, title, horseName }: { uploadId: string; horseRef: string; title: string; horseName: string }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (msg?.ok) return <p role="status" className="text-[14.5px] text-muted">{msg.message}</p>;
  if (!asking) {
    return <button type="button" onClick={() => setAsking(true)} className="min-h-11 w-fit font-semibold text-error underline" aria-label={`Remove ${title} from ${horseName}`}>Remove</button>;
  }
  return (
    <div className="grid gap-2 rounded-[12px] border border-line p-3" role="group" aria-label="Remove file">
      <p className="long-text">Take <strong>{title}</strong> off {horseName}? It stays in your Uploads, so you can link it again.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} className="btn min-h-12 rounded-[12px] bg-error px-5 font-semibold text-white"
          onClick={() => start(async () => { const r = await removeHorseFileAction(uploadId, horseRef); setMsg(r); if (r.ok) router.refresh(); })}>
          {pending ? "Removing…" : "Yes, remove"}
        </button>
        <button type="button" onClick={() => { setAsking(false); setMsg(null); }} className="min-h-12 px-4 font-semibold underline">Cancel</button>
      </div>
      {msg && !msg.ok && <p role="status" className="text-error">{msg.message}</p>}
    </div>
  );
}
