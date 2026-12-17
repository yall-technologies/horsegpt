"use client";
import { useActionState } from "react";
import { saveNomination, type NominateState } from "@/app/(app)/incentives/check/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";

// The one-tap nomination: program, horse, verdict, fee and deadline in one card, and a single Confirm that saves the member's own record.
export function NominationCard({ animalId, horse, program, year, verdict, tone, line, fee, deadline, saved }: {
  animalId: string | null; horse: string; program: string; year: number; verdict: string; tone: "ok" | "warn" | "neutral"; line: string;
  fee: string | null; deadline: string | null; saved: boolean;
}) {
  const [s, action, pending] = useActionState<NominateState, FormData>(saveNomination, {});
  const done = s.ok || saved;
  return (
    <section aria-labelledby="nom-h" className="grid gap-3 rounded-[16px] border-[1.5px] border-teal bg-card p-4 md:p-5">
      <h2 id="nom-h" className="text-[19px]">Nominate {horse}</h2>
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {([["Program", program], ["Horse", horse], ["Year", String(year)], ["Fee", fee ?? "Not listed, check the program"], ["Deadline", deadline ?? "Not listed, check the program"]] as const).map(([k, v]) => (
          <div key={k} className="flex gap-3 border-b border-line py-2"><dt className="w-24 shrink-0 text-muted">{k}</dt><dd className="min-w-0 font-semibold long-text">{v}</dd></div>
        ))}
      </dl>
      <p className="flex flex-wrap items-center gap-2"><Badge tone={tone}>{verdict}</Badge><span className="font-semibold">{line}</span></p>
      {done ? (
        <p role="status" className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3.5 py-2.5 text-[15px]"><Icon name="check" className="mt-0.5 shrink-0 text-ok" /><span>{s.message ?? `${program} ${year} is saved in ${horse}'s records.`}</span></p>
      ) : animalId ? (
        <form action={action} className="grid gap-2">
          <input type="hidden" name="animal_id" value={animalId} />
          <input type="hidden" name="program_name" value={program} />
          <input type="hidden" name="year" value={year} />
          <input type="hidden" name="paid_status" value="unpaid" />
          {s.error && <p role="alert" className="error-box">{s.error}</p>}
          <Button type="submit" variant="primary" disabled={pending} className="min-h-12 w-full sm:w-auto sm:justify-self-start">{pending ? "Saving…" : "Confirm nomination record"}</Button>
          <p className="text-[15px] text-muted">This keeps a note on {horse} that you nominated for {program}. It doesn&apos;t send anything to the program: nominate and pay with them directly.</p>
        </form>
      ) : <p className="text-[15px]">To keep a nomination record, add {horse} to My horses first, then open this link again.</p>}
    </section>
  );
}
