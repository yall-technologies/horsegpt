"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@core/ui/button";
import { ActButton } from "@features/money";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { linkMakeAction } from "../actions/link-make-action";
import { linkStopAction } from "../actions/link-stop-action";

type Said = { ok: boolean; message: string } | null;

/** A private link to the packet for someone without an account. The address shows once, right after it is made. */
export function PacketLink({ claimId, ends, opened }: { claimId: string; ends: string | null; opened: boolean }) {
  const id = useId(), router = useRouter();
  const [url, setUrl] = useState(""), [armed, setArmed] = useState(false), [copied, setCopied] = useState(false), [said, setSaid] = useState<Said>(null);
  const [pending, start] = useTransition();
  const make = () => {
    if (ends && !armed) { setArmed(true); return; }
    setArmed(false);
    start(async () => {
      const f = new FormData();
      f.set("id", claimId);
      try {
        const r = await linkMakeAction(f);
        setSaid(r); setCopied(false);
        if (r.ok && r.path) { setUrl(`${window.location.origin}${r.path}`); router.refresh(); }
      } catch { setSaid({ ok: false, message: "No signal. Nothing was changed." }); }
    });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setSaid({ ok: false, message: "Copy didn't work. Press and hold the link to copy it." }); }
  };
  return (
    <section aria-label="Private link" className="no-print grid gap-2 rounded-[14px] border border-line bg-card p-4">
      <h2 className="text-[19px]">Private link</h2>
      <p>For an insurer without an account. Anyone with the link can read the packet and its papers until it ends.</p>
      {ends && <p><span>Works until</span> <span className="num font-semibold">{ends}</span>. <span>{opened ? "It has been opened." : "Nobody has opened it yet."}</span></p>}
      {url && (
        <>
          <Field label="Copy this link now" htmlFor={id} hint="It isn't shown again."><TextInput id={id} readOnly value={url} onFocus={(e) => e.target.select()} aria-describedby={`${id}-hint`} /></Field>
          <div><Button size="sm" variant="primary" onClick={copy}>{copied ? "Copied" : "Copy link"}</Button></div>
        </>
      )}
      <div className="flex flex-wrap items-start gap-2">
        {!url && <Button size="sm" variant={armed ? "danger" : "secondary"} disabled={pending} onClick={make}>{armed ? "Tap again. The old link stops" : "Make a private link"}</Button>}
        {ends && <ActButton action={async (f) => { const r = await linkStopAction(f); if (r?.ok) { setUrl(""); setSaid(null); } return r; }} fields={{ id: claimId }} label="Stop the link" about="claim packet" variant="ghost" />}
      </div>
      <Note r={said} />
    </section>
  );
}
