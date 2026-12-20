"use client";
import { startTransition, useActionState, useState } from "react";
import { askForData } from "../services/ask-for-data-action";
import { type SendState } from "../services/send-ticket-action";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";

const ok = "rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok";

// One data request: a full copy, a correction, hiding a name, or deleting the account.
export function DataRequestForm({ kind, label, noteLabel, noteRequired }: { kind: "export" | "correct" | "hide"; label: string; noteLabel?: string; noteRequired?: boolean }) {
  const [s, run, pending] = useActionState<SendState, FormData>(askForData, {});
  const [note, setNote] = useState("");
  if (s.done) return <p role="status" className={ok}>{s.done}</p>;
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(); fd.set("kind", kind); fd.set("note", note);
      startTransition(() => run(fd));
    }}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {noteLabel && (
        <div className="field">
          <label htmlFor={`note-${kind}`}>{noteLabel}{!noteRequired && <span className="font-normal text-muted"> (optional)</span>}</label>
          <textarea id={`note-${kind}`} className="input" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
      <Button type="submit" disabled={pending || (noteRequired && note.trim().length < 2)} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Sending…" : label}</Button>
    </form>
  );
}

// Delete my account: asks separately whether to hide the name on results pages (Yes or No, no default),
// then a typed DELETE to confirm.
export function DeleteRequestForm() {
  const [s, run, pending] = useActionState<SendState, FormData>(askForData, {});
  const [hide, setHide] = useState<"" | "yes" | "no">("");
  const [confirm, setConfirm] = useState("");
  const [note, setNote] = useState("");
  if (s.done) return <p role="status" className={ok}>{s.done}</p>;
  const choice = (v: "yes" | "no", l: string) => (
    <label className={cx("inline-flex min-h-14 cursor-pointer items-center justify-center text-center rounded-[14px] border-[1.5px] px-4 font-semibold md:min-h-12",
      "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal",
      hide === v ? "border-ink bg-ink text-white" : "border-line bg-card text-ink hover:bg-soft")}>
      <input type="radio" name="hide_name" value={v} checked={hide === v} onChange={() => setHide(v)} className="sr-only" />{l}
    </label>
  );
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(); fd.set("kind", "delete"); fd.set("hide_name", hide); fd.set("confirm", confirm); fd.set("note", note);
      startTransition(() => run(fd));
    }}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Results pages are public records of shows. Should we also hide your name on them?</legend>
        <div className="grid max-w-xl gap-2 sm:grid-cols-2">{choice("yes", "Yes, hide my name")}{choice("no", "No, leave results as they are")}</div>
      </fieldset>
      <div className="field">
        <label htmlFor="del-note">Anything we should know <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="del-note" className="input" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="field max-w-xs">
        <label htmlFor="del-confirm">Type DELETE to confirm</label>
        <input id="del-confirm" className="input" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <Button type="submit" variant="danger" icon="trash" disabled={pending || !hide || confirm.trim().toUpperCase() !== "DELETE"} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending…" : "Ask to delete my account"}
      </Button>
    </form>
  );
}
