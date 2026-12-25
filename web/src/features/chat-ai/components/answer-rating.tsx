"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { rateAnswer } from "../actions/rate-answer";
import type { AnswerRef, Rating } from "../domain/answer-rating";
import { WrongAnswerForm } from "./wrong-answer-form";

// Thumbs under an answer. A thumbs down asks what was wrong and can send the team a copy.
export function AnswerRating({ answer, given, children }: { answer: AnswerRef; given?: Rating; children: (thumbs: React.ReactNode, panel: React.ReactNode) => React.ReactNode }) {
  const t = useT();
  const [rating, setRating] = useState<Rating>(given ?? null);
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState("");
  const [busy, start] = useTransition();
  const rate = (tapped: 1 | -1) => start(async () => {
    const next = rating === tapped ? null : tapped;
    const before = rating;
    setRating(next);
    setSaid("");
    setOpen(next === -1);
    const r = await rateAnswer(answer, next);
    if (!r.ok) { setRating(before); setOpen(false); setSaid(t("rate.failed")); }
    else if (next === 1) setSaid(t("rate.thanks"));
  });
  const thumb = (value: 1 | -1) => (
    <button type="button" disabled={busy} aria-pressed={rating === value} onClick={() => rate(value)}
      aria-label={t(value === 1 ? "rate.good" : "rate.bad")} title={t(value === 1 ? "rate.good" : "rate.bad")}
      className={cx("grid h-11 w-11 place-items-center rounded-[10px] hover:bg-soft hover:text-ink", rating === value && "bg-soft text-teal-dark")}>
      <Icon name={value === 1 ? "thumbUp" : "thumbDown"} />
    </button>
  );
  return children(
    <>{thumb(1)}{thumb(-1)}</>,
    <>
      {open && <WrongAnswerForm answer={answer} onDone={(words) => { setOpen(false); setSaid(words); }} />}
      <p role="status" className="text-[14px] text-muted">{said}</p>
    </>,
  );
}
