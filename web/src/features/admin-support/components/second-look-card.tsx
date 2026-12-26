import Link from "next/link";
import { Badge, Card } from "@core/ui";
import { canPutBack, hiddenKind, hiddenReason } from "../domain/hidden-reason";
import type { SecondLook } from "../server/fair-decisions";
import { secondLookDecideAction } from "../services/second-look-decide-action";
import { when } from "./bits";
import { ReasonForm } from "./reason-form";

const SETTLED = { put_back: "Put back", kept: "Kept hidden" } as const;
const KEEP = { value: "keep", label: "Keep it hidden" };
const PUT_BACK = { value: "put_back", label: "Put it back", variant: "primary" as const };

export function SecondLookCard({ look, owner }: { look: SecondLook; owner: boolean }) {
  const elses = Boolean(look.hidden_by_me) && !owner;
  const label = look.target_label || "Open it";
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{hiddenKind(look.target_kind)}</Badge>
        {look.target_href ? <Link href={look.target_href} className="inline-flex min-h-11 items-center text-[17px] font-semibold long-text">{label}</Link>
          : look.target_label && <span className="text-[17px] font-semibold long-text">{look.target_label}</span>}
        {look.status !== "open" && <Badge tone={look.status === "put_back" ? "ok" : "neutral"}>{SETTLED[look.status]}</Badge>}
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[max-content_1fr]">
        <dt className="font-semibold">Why it was hidden</dt><dd>{hiddenReason(look.reason)}</dd>
        <dt className="font-semibold">Hidden by</dt><dd>{look.hidden_by_name ?? "Not recorded"}</dd>
        {look.hidden_note && <><dt className="font-semibold">Their note</dt><dd className="whitespace-pre-wrap long-text">{look.hidden_note}</dd></>}
        <dt className="font-semibold">Member</dt><dd>{look.member_name ?? "Not recorded"}</dd>
        <dt className="font-semibold">What they wrote</dt><dd className="whitespace-pre-wrap long-text">{look.body}</dd>
        <dt className="font-semibold">Asked</dt><dd className="tabular-nums">{when(look.created_at)}</dd>
        {look.answer && <><dt className="font-semibold">Answer sent</dt><dd className="whitespace-pre-wrap long-text">{look.answer}</dd></>}
        {look.decided_at && <><dt className="font-semibold">Settled</dt><dd className="tabular-nums">{when(look.decided_at)}</dd></>}
      </dl>
      {look.status === "open" && (elses ? <p className="notice text-[15px]">You hid this one, so somebody else has to decide it.</p> : (
        <>
          {!canPutBack(look.target_kind) && <p className="hint">This kind can&rsquo;t be put back from here.</p>}
          <ReasonForm action={secondLookDecideAction} hidden={{ id: look.id }} idPrefix={`s-${look.id}`}
            reasonLabel="Your answer to the member" reasonHint="The member reads these words as your answer. Also saved in the log."
            buttons={canPutBack(look.target_kind) ? [PUT_BACK, KEEP] : [KEEP]} />
        </>
      ))}
    </Card>
  );
}
