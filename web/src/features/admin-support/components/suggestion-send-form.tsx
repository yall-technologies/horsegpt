"use client";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@core/ui/button";
import { AREAS } from "@/lib/areas";
import { SUGGESTION_MAX, SUGGESTION_MIN } from "../domain/suggestion-board";
import { suggestionSendAction, type SendResult } from "../services/suggestion-send-action";

export function SuggestionSendForm() {
  const [res, setRes] = useState<SendResult | null>(null);
  const [busy, start] = useTransition();
  // Sent by hand so a failed send keeps every word that was typed.
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    start(async () => {
      const r = await suggestionSendAction(new FormData(form))
        .catch(() => ({ ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }));
      setRes(r);
      if (r.ok) form.reset();
    });
  };
  return (
    <form onSubmit={send} className="mb-5 grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="field">
        <label htmlFor="sug-area">What is it about?</label>
        <select id="sug-area" name="area" className="input" required defaultValue="">
          <option value="" disabled>Pick one</option>
          {AREAS.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="sug-body">Your suggestion</label>
        <textarea id="sug-body" name="body" className="input" rows={3} required minLength={SUGGESTION_MIN} maxLength={SUGGESTION_MAX} />
      </div>
      {res && <p role={res.ok ? "status" : "alert"} className={res.ok ? "text-ok" : "error-box"}>{res.message}</p>}
      <Button type="submit" variant="primary" icon="plus" disabled={busy} className="sm:justify-self-start">{busy ? "Posting…" : "Post suggestion"}</Button>
    </form>
  );
}
