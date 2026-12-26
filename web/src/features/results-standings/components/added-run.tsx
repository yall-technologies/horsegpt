import { ActionForm } from "@/components/community/action-form";
import { Field, Select } from "@/components/care/fields";
import { day, usd } from "@/components/results/format";
import { ordinal } from "@/lib/social-core";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { askShow } from "../actions/ask-show";
import { checkRun } from "../actions/check-run";
import { sayAdded } from "../actions/say-added";
import { setRunSeen } from "../actions/set-run-seen";
import type { AddedRun } from "../data/added-runs";
import { CHECKED_LABEL, SEEN_LABEL, canAsk, seenChoices } from "../domain/added";
import { ODD_LABEL } from "../domain/odd-run";
import { trustOf } from "../domain/trust";

const CENTS = 100;
const TONE = { verified: "ok", rejected: "warn", pending: "gold", unverified: "neutral" } as const;
export type Part = "mine" | "waiting" | "others";

function Facts({ r, needed }: { r: AddedRun; needed: number | null }) {
  const trust = trustOf(r.votes, needed);
  return (
    <div className="grid gap-1">
      <p className="text-[17px] font-semibold long-text">{r.horse_name ?? "Horse not named"}</p>
      <p className="text-[15.5px] long-text">{[r.place ? ordinal(r.place) : null, r.time_text, r.money_cents ? usd(r.money_cents / CENTS) : null, r.event_name, r.class_name, day(r.run_on), r.rider_name].filter(Boolean).join(" · ")}</p>
      <p className="flex flex-wrap items-center gap-2"><Badge tone={TONE[r.verification]}>{CHECKED_LABEL[r.verification]}</Badge>
        {r.verified_at && <span className="text-[14.5px] text-muted num">{day(r.verified_at)}</span>}
        {trust === "confirmed" && <Badge tone="ok">Confirmed by members</Badge>}{trust === "questioned" && <Badge tone="warn">A member says this is wrong</Badge>}</p>
      {r.odd.map((o) => <p key={o} className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15.5px]" data-testid="odd-run">{ODD_LABEL[o]}</p>)}
      {r.visibility === "members" && <p className="text-[15px]"><span className="text-muted">Members who say it&apos;s right:</span> <strong className="num">{r.votes.right}</strong> · <span className="text-muted">wrong:</span> <strong className="num">{r.votes.wrong}</strong></p>}
    </div>
  );
}

function Mine({ r }: { r: AddedRun }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <ActionForm key={r.visibility} action={setRunSeen} hidden={{ id: r.id }} submit="Save who sees it" variant="secondary">
        <Field label="Who sees this run" htmlFor={`seen-${r.id}`}><Select id={`seen-${r.id}`} name="seen" defaultValue={r.visibility}>{seenChoices(r.animal_id !== null).map((s) => <option key={s} value={s}>{SEEN_LABEL[s]}</option>)}</Select></Field>
      </ActionForm>
      {canAsk(r) && <ActionForm key={r.verification} action={askShow} hidden={{ id: r.id }} submit="Ask the show to confirm" variant="secondary" />}
    </div>
  );
}

function Say({ r }: { r: AddedRun }) {
  const { mine } = r.votes;
  return (
    <ActionForm key={mine ?? "none"} action={sayAdded} hidden={{ id: r.id, says: mine === "right" ? "none" : "right" }} submit={mine === "right" ? "Take my mark back" : "It's right"} variant="secondary"
      extraButtons={<Button type="submit" name="says" value={mine === "wrong" ? "none" : "wrong"}>{mine === "wrong" ? "Take my mark back" : "It's wrong"}</Button>} />
  );
}

/** One run a rider added, with what the person looking at it can do. */
export function AddedRunRow({ r, part, needed, open }: { r: AddedRun; part: Part; needed: number | null; open: boolean }) {
  return (
    <li className="grid gap-3 px-4 py-4 md:px-5">
      <Facts r={r} needed={needed} />
      {part === "mine" && <Mine r={r} />}
      {part === "waiting" && <ActionForm action={checkRun} hidden={{ id: r.id, says: "yes" }} submit="Yes, this is right" extraButtons={<Button type="submit" name="says" value="no">No, it&apos;s not right</Button>} />}
      {part === "others" && open && <Say r={r} />}
    </li>
  );
}
