"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { deleteReview } from "../actions/review-delete";
import { saveReview } from "../actions/review-save";
import type { Review } from "../domain/types";
import { STAR_VALUES } from "./stars";
import { SureButton } from "./sure-button";
import { useAppCall } from "./use-app-call";

const WORDS_MAX = 1000;
const STAR = 28;

export function ReviewForm({ app, mine }: { app: string; mine: Review | null }) {
  const id = useId();
  const router = useRouter();
  const [stars, setStars] = useState(mine?.stars ?? 0);
  const [words, setWords] = useState(mine?.words ?? "");
  const { error, busy, run, setError } = useAppCall();
  const save = () => { if (stars) run(() => saveReview(app, stars, words), () => router.refresh()); else setError("Pick 1 to 5 stars first."); };
  return (
    <form className="grid gap-3 rounded-[16px] border border-line bg-card p-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {mine?.hidden && <p className="notice">Staff hid this review. Only you can see it.</p>}
      <fieldset>
        <legend className="label">{mine ? "Your stars" : "Give it stars"}</legend>
        <div className="flex">
          {STAR_VALUES.map((n) => (
            <label key={n} className="relative grid h-12 w-12 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal">
              <input type="radio" name={`${id}-stars`} value={n} checked={stars === n} onChange={() => setStars(n)} aria-label={n === 1 ? "1 star" : `${n} stars`} className="absolute inset-0 cursor-pointer opacity-0" />
              <Icon name="star" size={STAR} fill={n <= stars ? "currentColor" : "none"} className={cx(n <= stars ? "text-gold-ink" : "text-muted")} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-words`}>What would you tell a friend about it? (optional)</label>
        <textarea id={`${id}-words`} className="input" rows={3} maxLength={WORDS_MAX} value={words} onChange={(e) => setWords(e.target.value)} />
      </div>
      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="primary" disabled={busy}>{busy ? "Saving" : mine ? "Save changes" : "Post review"}</Button>
        {mine && <SureButton label="Delete my review" sure="Tap again to delete" busy={busy} onSure={() => run(() => deleteReview(app), () => router.refresh())} />}
      </div>
    </form>
  );
}
