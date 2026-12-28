import Link from "next/link";
import { DeskForm } from "@core/desk/desk-form";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { answerConsent } from "../actions/answer-consent";
import type { Consent } from "../domain/types";
import { NOTE_LABELS } from "../domain/visit-item";

const WORDS = { asked: "Waiting for you", yes: "You said yes", no: "You said no" } as const;

export const ConsentCard = ({ consent: c, days, on }: { consent: Consent; days: number; on: boolean }) => (
  <Card className="grid gap-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{c.page_name} and {c.horse}</h2><Badge tone={c.answer === "asked" ? "warn" : c.answer === "yes" ? "ok" : "neutral"}>{WORDS[c.answer]}</Badge></div>
    <p><Link href={`/profiles/${c.page_slug}`} className="inline-flex min-h-12 items-center">See {c.page_name}&rsquo;s page</Link></p>
    {c.waiting.map((v, i) => (
      <div key={i} className="grid gap-1 rounded-[12px] border border-line p-3">
        <h3 className="text-[17px]">Visit on {longDate(v.day)}</h3>
        {v.work.length > 0 && <p className="long-text">Work done: {v.work.join(", ")}</p>}
        {(["found", "means", "plan"] as const).map((k) => v[k] && <p key={k} className="whitespace-pre-wrap long-text">{NOTE_LABELS[k]}: {v[k]}</p>)}
      </div>
    ))}
    <p>{c.answer === "asked" ? `Yes adds the visits above to ${c.horse}'s record, and their later visits too, for ${days} days. No adds nothing.`
      : c.ends_on ? (c.answer === "yes" ? `Their visits for ${c.horse} go on the record until ${longDate(c.ends_on)}.` : `They can't add visits for ${c.horse} until ${longDate(c.ends_on)}.`) : ""}</p>
    {on && <div className="flex flex-wrap items-start gap-2">
      {c.answer !== "yes" && <DeskForm action={answerConsent} submit={`Yes, add ${c.horse}'s visits`} hidden={{ consent: c.id, answer: "yes" }} />}
      {c.answer !== "no" && <DeskForm action={answerConsent} submit={c.answer === "yes" ? "Stop adding new ones" : "No"} variant="secondary" hidden={{ consent: c.id, answer: "no", was: c.answer }} />}
    </div>}
  </Card>
);
