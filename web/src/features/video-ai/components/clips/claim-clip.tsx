"use client";
import Link from "next/link";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@core/ui/button";
import { Field, Select } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { claimClipAction } from "../../actions/claim-clip";

type Horses = { id: string; name: string }[];
const RESULT = {
  claimed: "This clip is yours. It's under My claims.",
  waiting: "Sent. Staff will check it, and we'll tell you when they answer.",
};

function ClaimForm({ clip, horses, failed, done }: { clip: string; horses: Horses; failed: boolean; done: (r: keyof typeof RESULT) => void }) {
  const id = useId();
  const [horse, setHorse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const send = (e: FormEvent) => {
    e.preventDefault();
    const f = new FormData();
    f.set("clip", clip);
    f.set("horse", horse);
    setError(null);
    start(async () => {
      try {
        const r = await claimClipAction(f);
        if (r.ok) done(r.value);
        else setError(r.error);
      } catch { setError("That didn't save. Check your signal and try again."); }
    });
  };
  if (failed) return <p role="alert">Your horses didn&apos;t load. Reload the page to try again.</p>;
  if (!horses.length) return <p>You need a horse on your account first. <Link href="/horses" className="inline-flex min-h-11 items-center">Add a horse</Link></p>;
  return (
    <form onSubmit={send} className="grid gap-3">
      <p>Claim a run that you rode, or that your horse ran.</p>
      <Field label="Horse" htmlFor={`${id}-horse`}>
        <Select id={`${id}-horse`} value={horse} onChange={(e) => setHorse(e.target.value)} required>
          <option value="">Pick your horse</option>
          <HorseOptions horses={horses} />
        </Select>
      </Field>
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
      <Button type="submit" variant="primary" disabled={busy || !horse} aria-busy={busy}>{busy ? "Sending…" : "Claim this run"}</Button>
    </form>
  );
}

/** The claim button on a clip, and what came of it. It stays on the card after the list refreshes. */
export function ClaimClip({ clip, open, horses, failed }: { clip: string; open: boolean; horses: Horses; failed: boolean }) {
  const [result, setResult] = useState<keyof typeof RESULT | null>(null);
  return (
    <div aria-live="polite" className="grid justify-items-start gap-2">
      {result ? <p className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2 font-semibold">{RESULT[result]}</p>
        : open && (
          <Sheet label="This is my run" title="Claim this run" icon="horse">
            <ClaimForm clip={clip} horses={horses} failed={failed} done={setResult} />
          </Sheet>
        )}
    </div>
  );
}
