import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { priceText, whenText } from "@/lib/booking-core";
import { moveJob } from "../actions/work-actions";
import type { Job } from "../domain/types";
import { dayText, STAGE } from "../domain/words";
import { BizForm } from "./biz-form";
import { TextField } from "./fields";
import { Fold, Row } from "./frame";
import { LocalTime } from "./local-time";
import { QuoteLines } from "./quote-lines";

const NOTE_MAX = 1000;
const NEXT: Partial<Record<Job["stage"], { to: string; label: string }>> = { yes: { to: "doing", label: "Start the job" }, set: { to: "doing", label: "Start the job" }, doing: { to: "done", label: "It's done" }, done: { to: "paid", label: "They paid me" } };
const WHO = { business: "the business", client: "the client" } as const;

/** One job, the same card for both sides. Each side only gets the buttons that are theirs. */
export function JobCard({ j, tz, business }: { j: Job; tz: string; business: boolean }) {
  const next = NEXT[j.stage], over = j.stage === "off" || j.stage === "paid", past = j.stage === "set" && j.set_for !== null && new Date(j.set_for) < new Date();
  const missed = j.no_show ? `No-show: ${WHO[j.no_show as keyof typeof WHO]} didn't come.` : j.off_by ? `Called off by ${WHO[j.off_by as keyof typeof WHO]}.` : null;
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2"><strong className="min-w-0 flex-1 text-[18px] long-text">{j.what}</strong><Badge tone={STAGE[j.stage].tone}>{STAGE[j.stage].label}</Badge></div>
      <p className="long-text">{business ? (j.client_ref ? <Link href={`/directory/pro/${j.profile_id}/clients/${j.client_ref}`}>{j.who}</Link> : j.who) : <Link href={`/profiles/${j.slug}`}>{j.business}</Link>}{j.total_cents !== null && <> · <span className="num font-semibold">{priceText(j.total_cents)}</span></>}</p>
      {j.set_for && !over && <p className="font-semibold">{whenText(j.set_for, tz)}</p>}
      {missed && <p>{missed}</p>}{j.note && <p className="text-muted long-text">{j.note}</p>}
      {j.paid_at && <p className="text-[14.5px] text-muted">Paid {dayText(j.paid_at)}</p>}
      <div className="flex flex-wrap items-start gap-2">
        {business && next && <BizForm action={moveJob} submit={next.label} hidden={{ job: j.id, to: next.to }} size="sm" />}
        {business && j.stage === "paid" && <BizForm action={moveJob} submit="Not paid after all" hidden={{ job: j.id, to: "done" }} size="sm" variant="ghost" />}
        {past && <BizForm action={moveJob} submit="They didn't come" sure="Tap again: no-show" hidden={{ job: j.id, to: "no_show" }} size="sm" variant="ghost" />}
        {!business && (j.stage === "done" || j.stage === "paid") && !j.reviewed && <ButtonLink href={`/profiles/${j.slug}#reviews`} size="sm" variant="primary" icon="star">Leave a review</ButtonLink>}
        {business ? j.handle && <ButtonLink href={`/members/${j.handle}`} size="sm" icon="envelope">Message them</ButtonLink> : <ButtonLink href={`/messages/new?profile=${encodeURIComponent(j.slug)}`} size="sm" icon="envelope">Message</ButtonLink>}
      </div>
      {business && !over && j.stage !== "done" && <Fold title={j.set_for ? "Change the day" : "Set the day"} open={j.stage === "yes"}><BizForm action={moveJob} submit="Save the day" hidden={{ job: j.id, to: "set" }} variant="secondary"><LocalTime name="set_for" label="Day and time" /></BizForm></Fold>}
      {j.lines && <Fold title="What's in the price"><QuoteLines lines={j.lines} total={j.total_cents ?? 0} /></Fold>}
      {!over && j.stage !== "done" && <Fold title="Call it off"><BizForm action={moveJob} submit="Call it off" sure="Tap again to call it off" hidden={{ job: j.id, to: "off" }} variant="danger" after="done"><TextField label="Why" optional name="note" maxLength={NOTE_MAX} hint="They see this." /></BizForm></Fold>}
    </Row>
  );
}
