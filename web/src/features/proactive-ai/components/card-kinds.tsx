"use client";
import { useState, useTransition } from "react";
import { Card } from "@core/ui";
import { setCardKind } from "../actions/set-card-kind";
import { lookOf, type CardKind } from "../domain/nudge-cards";

/** Which kinds of card a member wants. Ticked means it can show. */
export function CardKinds({ kinds }: { kinds: CardKind[] }) {
  const [off, setOff] = useState(() => new Set(kinds.filter((k) => k.muted).map((k) => k.slug)));
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const flip = (slug: string, mute: boolean) => start(async () => {
    const ok = await setCardKind(slug, mute);
    setFailed(!ok);
    if (ok) setOff((was) => { const next = new Set(was); if (mute) next.add(slug); else next.delete(slug); return next; });
  });
  return (
    <section aria-labelledby="h-kinds" className="mt-7">
      <h2 id="h-kinds" className="mb-2.5">What to tell you about</h2>
      <Card>
        <fieldset disabled={busy} className="grid gap-x-6 md:grid-cols-2">
          <legend className="sr-only">Kinds of card</legend>
          {kinds.map((k) => (
            <label key={k.slug} className="flex min-h-12 items-center gap-3">
              <input type="checkbox" className="h-6 w-6 accent-teal" checked={!off.has(k.slug)} onChange={(e) => flip(k.slug, !e.target.checked)} />
              <span>{lookOf(k.slug, k.label).title}</span>
            </label>
          ))}
        </fieldset>
        {failed && <p role="alert" className="mt-2 text-error">That didn&apos;t save. Try again.</p>}
      </Card>
    </section>
  );
}
