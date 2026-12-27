"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { copyInvoice } from "../actions/invoice-copy";
import { makeLink } from "../actions/invoice-link";
import { inBook } from "../domain/book";
import type { Result } from "../domain/form";

const OFFLINE = { ok: false, message: "No signal. Nothing was changed." };
const form = (invoice: string) => { const f = new FormData(); f.set("invoice", invoice); return f; };

/** Makes a new draft from this one and opens it. */
export function CopyInvoice({ invoice, label, bookKey }: { invoice: string; label: string; bookKey: string }) {
  const router = useRouter();
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const press = () => start(async () => {
    try {
      const r = await copyInvoice(form(invoice));
      setResult(r);
      if (r?.ok && r.id) router.push(inBook(`/money/invoices/${r.id}`, { key: bookKey }));
    } catch { setResult(OFFLINE); }
  });
  return <span className="inline-grid gap-1"><Button size="sm" disabled={pending} onClick={press}>{pending ? "Saving..." : label}</Button><Note r={result} /></span>;
}

/** A private link for a client without an account. The link is on screen once: copy it then. */
export function PrivateLink({ invoice, hasOne }: { invoice: string; hasOne: boolean }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [armed, setArmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const press = () => {
    if (hasOne && !url && !armed) { setArmed(true); return; }
    setArmed(false);
    start(async () => {
      try {
        const r = await makeLink(form(invoice));
        setResult(r);
        setCopied(false);
        if (r?.ok && r.code) setUrl(`${window.location.origin}/invoice/${r.code}`);
      } catch { setResult(OFFLINE); }
    });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setResult({ ok: false, message: "Copy didn't work. Press and hold the link to copy it." }); }
  };
  return (
    <div className="grid gap-2">
      {hasOne && !url && <p className="text-muted">A link was already made. A new one stops the old one.</p>}
      {!url && <div><Button size="sm" variant={armed ? "danger" : "secondary"} disabled={pending} onClick={press}>{armed ? "Tap again for a new link" : "Make a private link"}</Button></div>}
      {url && (
        <div className="grid gap-2">
          <Field label="Private link" htmlFor={id} hint="Anyone with this link can see this invoice."><TextInput id={id} readOnly value={url} onFocus={(e) => e.target.select()} aria-describedby={`${id}-hint`} /></Field>
          <div><Button size="sm" variant="primary" onClick={copy}>{copied ? "Copied" : "Copy link"}</Button></div>
        </div>
      )}
      <Note r={result} />
    </div>
  );
}
