"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { acceptViewCode } from "../actions/accept-view-code";
import { makeViewCode } from "../actions/make-view-code";
import { VIEWER_ROLES } from "../domain/viewer-roles";

/** Makes a link to the open books. It is shown once, so it can be copied. */
export function CodeForm({ book }: { book: string }) {
  const id = useId();
  const router = useRouter();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState("");
  const { result, pending, onSubmit } = useSubmit(async (f) => {
    const r = await makeViewCode(f);
    if (r.ok && r.code) { setLink(`${window.location.origin}/money/share?code=${r.code}`); setCopied(""); }
    return r;
  }, () => router.refresh());
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied("Copied."); } catch { setCopied("Press and hold the link to copy it."); }
  };
  return (
    <div className="grid gap-4">
      <form onSubmit={onSubmit} aria-label="Let someone look" className="grid gap-4">
        <input type="hidden" name="book" value={book} />
        <Field label="Their name" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="label" maxLength={80} required autoComplete="off" /></Field>
        <Field label="They are your" htmlFor={`${id}-r`}><Select id={`${id}-r`} name="role">{Object.entries(VIEWER_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Making..." : "Make a link"}</Button></div>
        {!result?.ok && <Note r={result} />}
      </form>
      {link && (
        <div role="status" className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3">
          <p className="font-semibold">Send this link to them now. It is shown only once and works one time.</p>
          <p className="break-all" data-testid="view-link">{link}</p>
          <div><Button onClick={copy}>Copy link</Button></div>
          <p aria-live="polite">{copied}</p>
        </div>
      )}
    </div>
  );
}

/** Opening a link never accepts it by itself: the person presses this. */
export function AcceptBooks({ code }: { code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const press = () => start(async () => {
    const f = new FormData();
    f.set("code", code);
    try {
      const r = await acceptViewCode(f);
      setResult(r);
      if (r.ok && r.shareId) router.push(`/money?book=s-${r.shareId}`);
    } catch { setResult({ ok: false, message: "No signal. Nothing was changed." }); }
  });
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="primary" disabled={pending} onClick={press}>{pending ? "Opening..." : "Open these books"}</Button>
      <Note r={result} />
    </div>
  );
}
