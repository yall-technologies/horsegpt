"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { CLAIM_FIELDS, REASON_MAX, claimRule, type ClaimField, type ClaimStatus } from "@/lib/community-core";
import { Button, buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { ClaimTracker } from "./claim-tracker";

export type WrongTarget = {
  kind: "result" | "horse" | "parentage" | "event" | "person";
  id: string;
  label: string; // "SAMPLE NOBLE GROVE · The BROTY 2026, Open 1D"
  current?: Partial<Record<ClaimField, string | null>>;
  postedAt?: string | null;
  imported?: boolean;
  fields?: ClaimField[];
  needsProof?: boolean;
};

const FIELDS_FOR: Record<WrongTarget["kind"], ClaimField[]> = {
  result: ["placing", "time", "money", "date", "horse", "rider", "owner", "not_real"],
  horse: ["sire", "dam", "owner", "not_real"],
  parentage: ["sire", "dam"],
  event: ["date", "not_real"],
  person: ["not_me"],
};

// "This is wrong" on any result, record line or horse: a button that opens the report form in a sheet
// (bottom sheet on phones, panel on laptops). Native <dialog>, so Escape closes and focus comes back.
export function WrongButton({ target, startOpen, label = "This is wrong", className }: { target: WrongTarget; startOpen?: boolean; label?: string; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(Boolean(startOpen));
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={cx("inline-flex min-h-12 items-center gap-1.5 rounded-[10px] px-2 text-[15px] font-semibold text-teal-dark underline underline-offset-4 hover:bg-soft", className)}>
        <Icon name="flag" size={17} />{label}<span className="sr-only">: {target.label}</span>
      </button>
      <dialog ref={ref} aria-labelledby={`${id}-t`} onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) close(); }}
        className={cx("m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40",
          "md:m-auto md:max-h-[88dvh] md:w-[640px] md:rounded-[20px]")}>
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-card px-4 py-2 md:px-6">
          <h2 id={`${id}-t`} className="min-w-0 flex-1 truncate">Report a wrong record</h2>
          <button type="button" onClick={close} aria-label="Close" className="grid h-12 w-12 place-items-center rounded-[10px] hover:bg-soft">
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="p-4 pb-8 md:p-6">{open && <WrongForm target={target} onDone={close} />}</div>
      </dialog>
    </>
  );
}

type Sent = { id: string; status: ClaimStatus; expected_by: string | null };

export function WrongForm({ target, onDone }: { target: WrongTarget; onDone?: () => void }) {
  const fields = CLAIM_FIELDS.filter((f) => (target.fields ?? FIELDS_FOR[target.kind]).includes(f.key));
  const [field, setField] = useState<ClaimField>(fields[0]?.key ?? "placing");
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const id = useId();
  const rule = claimRule(field, target.postedAt ?? null, Boolean(target.imported));
  const proofFirst = rule.evidenceRequired || Boolean(target.needsProof);
  const meta = CLAIM_FIELDS.find((f) => f.key === field)!;
  const current = target.current?.[field] ?? null;
  const hasProof = files.length > 0 || link.trim().length > 0;

  if (sent) {
    return (
      <div className="grid gap-4" role="status" aria-live="polite">
        <p className="flex items-center gap-2 text-[18px] font-semibold"><Icon name="check" className="text-ok" />Claim sent</p>
        <ClaimTracker status={sent.status} expectedBy={sent.expected_by} />
        <p className="text-[15.5px]">
          {target.kind === "person" ? "A person checks it. If you're right, the name and its results go back to their own page."
            : sent.status === "question"
            ? "With no proof, this goes to whoever added the record as a question. The record stays as it is while they answer."
            : "Reviewers check your proof against the record. The owner, rider and producer of this result are told. The record shows \"Disputed: evidence under review\" until it's decided."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/claims/${sent.id}`} className={buttonClass("primary")}>Follow this claim</Link>
          {onDone && <Button onClick={onDone}>Close</Button>}
        </div>
      </div>
    );
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (proofFirst && !hasProof) { setError("Add a photo, PDF or link as proof. This record needs proof to be questioned."); return; }
    if (files.length && !form.get("mine")) { setError("Tick the box to say the proof is yours to share."); return; }
    if (!navigator.onLine) { setError("No signal. Your claim is still here: send it when you have signal."); return; }
    form.set("target_kind", target.kind);
    form.set("target_id", target.id);
    form.set("target_label", target.label);
    form.set("field", field);
    form.set("current_value", current ?? "");
    form.set("posted_at", target.postedAt ?? "");
    form.delete("file");
    for (const f of files) form.append("file", f, f.name);
    setBusy(true);
    try {
      const res = await fetch("/api/claims", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "That didn't send. Try again.");
      else setSent(data as Sent);
    } catch {
      setError("That didn't send. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <p className="rounded-[12px] bg-side px-3.5 py-3 text-[15.5px]"><span className="font-semibold">Record: </span><span className="long-text">{target.label}</span></p>

      {fields.length > 1 && <fieldset>
        <legend className="mb-2 font-semibold">What&apos;s wrong? Pick one thing.</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {fields.map((f) => (
            <label key={f.key} className={cx("flex min-h-14 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-3 py-2 text-[15.5px] font-semibold md:min-h-12",
              field === f.key ? "border-teal bg-teal-soft text-teal-dark" : "border-line bg-card hover:bg-soft", f.key === "not_real" && "col-span-2 md:col-span-3")}>
              <input type="radio" name="field_pick" value={f.key} checked={field === f.key} onChange={() => setField(f.key)} className="h-5 w-5 accent-[var(--color-teal)]" />
              {f.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[14.5px] text-muted">One thing per claim, so reviewers decide one question at a time.</p>
      </fieldset>}

      {current && <p className="text-[15.5px]"><span className="text-muted">Now shows: </span><strong className="num">{current}</strong></p>}

      {!meta.answer ? (
        <Field label="What it should be" htmlFor={`${id}-v`} hint={meta.hint}>
          <TextInput id={`${id}-v`} name="proposed_value" required autoComplete="off" aria-describedby={`${id}-v-hint`} />
        </Field>
      ) : <input type="hidden" name="proposed_value" value={meta.answer} />}

      <Field label="Proof (photo, PDF or a link)" htmlFor={`${id}-f`}
        hint={proofFirst ? "Proof is needed for this one." : "Optional, but claims with proof are reviewed first. Without proof it goes in as a question."}>
        <input id={`${id}-f`} type="file" accept="image/*,application/pdf,.heic,.heif" multiple aria-describedby={`${id}-f-hint`}
          onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 4))}
          className="block w-full text-[15px] file:mr-3 file:min-h-12 file:rounded-[12px] file:border-[1.5px] file:border-line file:bg-card file:px-4 file:font-semibold file:text-ink hover:file:bg-soft" />
      </Field>
      {files.length > 0 && (
        <ul className="grid gap-1 text-[15px]">
          {files.map((f) => <li key={f.name} className="flex items-center gap-2"><Icon name="doc" size={17} className="text-muted" /><span className="long-text">{f.name}</span></li>)}
        </ul>
      )}
      <Field label="Link to posted results" htmlFor={`${id}-l`}>
        <TextInput id={`${id}-l`} name="link" type="url" inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
      </Field>
      {files.length > 0 && (
        <label className="flex min-h-12 items-start gap-3 text-[15.5px]">
          <input type="checkbox" name="mine" value="1" className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
          <span>This proof is mine to share, and account numbers on any payout stub are covered.</span>
        </label>
      )}

      <Field label="Why (short)" htmlFor={`${id}-r`} hint={`${reason.length} of ${REASON_MAX} characters`}>
        <TextArea id={`${id}-r`} name="reason" maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby={`${id}-r-hint`}
          placeholder={target.kind === "person" ? "For example: she is my sister" : "For example: the posted results show a tie for 2nd"} />
      </Field>

      <div className="grid gap-1 rounded-[12px] border border-line bg-side px-3.5 py-3 text-[15px]">
        {rule.note && <p>{rule.note}</p>}
        <p>{target.kind === "person" ? "A person checks it. If you're right, the name and its results go back to their own page." : "The owner, rider and producer of this record are told."} Labels on the record describe the review, never a person.</p>
      </div>

      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy} aria-busy={busy} className="w-full md:w-auto">{busy ? "Sending…" : "Send claim"}</Button>
        {onDone && <Button onClick={onDone} className="w-full md:w-auto">Cancel</Button>}
      </div>
    </form>
  );
}
