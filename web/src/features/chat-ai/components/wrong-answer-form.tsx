"use client";
import { useId, useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { Chip } from "@core/ui/chip";
import { rateAnswer } from "../actions/rate-answer";
import { reportAnswer } from "../actions/report-answer";
import { RATE_NOTE_MAX, WRONG_REASONS, type AnswerRef, type WrongReason } from "../domain/answer-rating";

// What was wrong with an answer. Nothing from the chat is copied to the team unless the box is ticked.
export function WrongAnswerForm({ answer, onDone }: { answer: AnswerRef; onDone: (said: string) => void }) {
  const t = useT();
  const id = useId();
  const [reason, setReason] = useState<WrongReason | undefined>();
  const [note, setNote] = useState("");
  const [copy, setCopy] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const send = () => start(async () => {
    setError("");
    const rated = await rateAnswer(answer, -1, reason, note);
    const sent = copy ? await reportAnswer(answer, note, copy) : undefined;
    if (!rated.ok || (sent && !sent.ok)) return setError(sent?.limit ? t("rate.limit", { n: sent.limit }) : t("rate.failed"));
    onDone(t(copy ? "rate.sent" : "rate.thanks"));
  });
  return (
    <div className="mt-2 grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-semibold">{t("rate.what")}</legend>
        <div className="flex flex-wrap gap-2">
          {WRONG_REASONS.map((r) => <Chip key={r} size="suggest" selected={reason === r} onClick={() => setReason(reason === r ? undefined : r)}>{t(`rate.${r}`)}</Chip>)}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-note`}>{t("rate.note")}</label>
        <textarea id={`${id}-note`} className="input" rows={2} maxLength={RATE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-teal" />
        <span>{t("rate.copy")}</span>
      </label>
      {error && <p role="alert" className="error-box">{error}</p>}
      <Button variant="primary" disabled={busy} onClick={send}>{t(busy ? "rate.sending" : "rate.send")}</Button>
    </div>
  );
}
