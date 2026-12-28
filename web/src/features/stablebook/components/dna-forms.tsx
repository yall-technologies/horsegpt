"use client";
import { useActionState } from "react";
import { Said as Answer } from "@features/my-horses";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { askDna } from "../actions/ask-dna";
import { stepDna } from "../actions/step-dna";
import type { Said } from "../domain/papers";

/** The sample went in the mail. */
export function DnaMailed({ order, since, today }: { order: string; since: string; today: string }) {
  const [s, send, sending] = useActionState<Said, FormData>(stepDna, null);
  return (
    <form action={send} onSubmit={keepTyped(send)} className="grid gap-3">
      <input type="hidden" name="order" value={order} /><input type="hidden" name="step" value="sent" />
      <div className="field"><label htmlFor={`mailed-${order}`}>Day you mailed it</label><input id={`mailed-${order}`} name="day" type="date" min={since} max={today} defaultValue={today} required className="input min-h-12" /></div>
      <Button type="submit" variant="primary" disabled={sending}>I mailed the sample</Button>
      <Answer s={s} />
    </form>
  );
}

export function DnaNeverMind({ order }: { order: string }) {
  const [s, send, sending] = useActionState<Said, FormData>(stepDna, null);
  return (
    <form action={send} className="grid gap-3">
      <input type="hidden" name="order" value={order} /><input type="hidden" name="step" value="stop" />
      <Button type="submit" disabled={sending}>Never mind</Button>
      <Answer s={s} />
    </form>
  );
}

/** Ask for a test from one of the labs on the price list. */
export function DnaAsk({ animalId, labs }: { animalId: string; labs: { key: string; words: string }[] }) {
  const [s, ask, asking] = useActionState<Said, FormData>(askDna, null);
  return (
    <form action={ask} onSubmit={keepTyped(ask)} className="grid gap-3">
      <input type="hidden" name="animal" value={animalId} />
      <div className="field"><label htmlFor="dna-lab">Lab and price</label>
        <select id="dna-lab" name="lab" required defaultValue="" className="input min-h-12"><option value="" disabled>Pick a lab</option>{labs.map((l) => <option key={l.key} value={l.key}>{l.words}</option>)}</select></div>
      <p className="text-muted">Nothing is charged here. We arrange it with the lab and tell you when to send the sample.</p>
      <Button type="submit" variant="primary" disabled={asking}>{asking ? "Asking…" : "Ask for the test"}</Button>
      <Answer s={s} />
    </form>
  );
}
