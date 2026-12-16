"use client";
import { useActionState } from "react";
import Link from "next/link";
import { saveAiTraining, type TState } from "@/app/(app)/account/actions";
import { Button } from "@/components/ui";

// Settings > Privacy. `optedOut` is null when the setting can't be read yet (backend not applied): the box is
// then shown disabled with a plain note, never silently on.
export function AiTrainingForm({ optedOut }: { optedOut: boolean | null }) {
  const [s, action, pending] = useActionState<TState, FormData>(saveAiTraining, {});
  const ready = optedOut !== null;
  const on = s.saved ? !s.optedOut : !optedOut;
  return (
    <form action={action} className="grid gap-3 max-w-xl">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.saved && <p role="status" className="notice">Saved. {s.optedOut ? "Your uploads and entries won't be used to improve the AI from now on." : "Thanks for helping improve HorseGPT."}</p>}
      <label className="flex items-start gap-3 min-h-11">
        <input type="checkbox" name="ai_training" defaultChecked={ready ? on : false} disabled={!ready} className="mt-1 h-5 w-5 accent-teal" />
        <span>
          <span className="font-semibold">Help improve HorseGPT&rsquo;s AI with my uploads and entries</span>
          <span className="block text-muted">We remove private details first: names of children, phone numbers, emails, home addresses, photo location data and payment details. Turning this off stops future use. <Link href="/legal/privacy#ai-training">How it works</Link></span>
        </span>
      </label>
      {!ready && <p className="text-[15px] text-muted">This setting opens soon. Until it does, nothing you add is used to improve the AI.</p>}
      <Button type="submit" variant="secondary" disabled={!ready || pending} className="justify-self-start">{pending ? "Saving…" : "Save privacy choice"}</Button>
    </form>
  );
}
