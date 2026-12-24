"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState, useRef, useState, type ReactNode } from "react";
import type { BreedingResult } from "@/app/(app)/breeding/actions";
import { Button } from "@core/ui/button";
import { Chip } from "@core/ui/chip";
import { FormNote } from "@/components/care/fields";
import type { IconName } from "@core/ui/icons";

type Action = (prev: BreedingResult, f: FormData) => Promise<BreedingResult>;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

export function useBreedingAction(action: Action, resetOnSave: boolean) {
  const form = useRef<HTMLFormElement>(null);
  const state = useActionState<BreedingResult, FormData>(async (prev, fd) => {
    let r: BreedingResult;
    try { r = await action(prev, fd); } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e; // redirects
      r = { ok: false, message: OFFLINE };
    }
    if (r?.ok && resetOnSave) form.current?.reset();
    return r;
  }, null);
  return { form, state };
}

/** A form that runs one breeding action and says what happened under it. Fields come in as children. */
export function ActionForm({ action, submit, icon = "check", children, hidden, className, resetOnSave = true, variant = "primary", sure = null }: {
  action: Action; submit: string; icon?: IconName; children?: ReactNode; hidden?: Record<string, string>; className?: string; resetOnSave?: boolean;
  variant?: "primary" | "secondary"; sure?: string | null;
}) {
  const { form, state: [result, run, pending] } = useBreedingAction(action, resetOnSave);
  return (
    <form ref={form} action={run} className={className ?? "grid gap-4"}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <SureButton type="submit" again={sure} variant={variant} icon={icon} disabled={pending}>{pending ? "Saving…" : submit}</SureButton>
      </div>
      <FormNote result={result} />
    </form>
  );
}

/**
 * Two taps: "Log a check" opens the results, one tap on a result saves it for today.
 * `open` skips the first tap (on the timeline the results show straight away).
 */
export function QuickCheck({ action, breedingId, label = "Log a check", open = false, kind = "pregnancy_check", back }: {
  action: Action; breedingId: string; label?: string; open?: boolean; kind?: "pregnancy_check" | "ultrasound"; back?: string;
}) {
  const [shown, setShown] = useState(open);
  const { form, state: [result, run, pending] } = useBreedingAction(action, false);
  return (
    <div className="grid gap-2">
      {!shown ? (
        <Button variant="secondary" size="sm" icon="check" className="justify-self-start" onClick={() => setShown(true)}>{label}</Button>
      ) : (
        <form ref={form} action={run} className="grid gap-2" aria-label="Check result">
          <input type="hidden" name="breeding" value={breedingId} />
          <input type="hidden" name="kind" value={kind} />
          {back && <input type="hidden" name="back" value={back} />}
          <p className="text-[15px] font-semibold">Result of today&apos;s check</p>
          <div className="flex flex-wrap gap-2">
            <Chip type="submit" name="result" value="in_foal" disabled={pending}>In foal</Chip>
            <Chip type="submit" name="result" value="open" disabled={pending}>Not in foal</Chip>
            <Chip type="submit" name="result" value="twins" disabled={pending}>Twins</Chip>
          </div>
        </form>
      )}
      <FormNote result={result} />
    </div>
  );
}

/** One tap per sign: each chip saves that sign for right now (foal watch). */
export function QuickSigns({ action, breedingId, options }: { action: Action; breedingId: string; options: [string, string][] }) {
  const { form, state: [result, run, pending] } = useBreedingAction(action, false);
  return (
    <form ref={form} action={run} className="grid gap-2" aria-label="Log a sign in one tap">
      <input type="hidden" name="breeding" value={breedingId} />
      <div className="flex flex-wrap gap-2">
        {options.map(([value, label]) => <Chip key={value} type="submit" name="quick" value={value} disabled={pending}>{label}</Chip>)}
      </div>
      <FormNote result={result} />
    </form>
  );
}
