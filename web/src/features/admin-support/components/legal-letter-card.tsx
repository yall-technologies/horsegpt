import Link from "next/link";
import { CORRECTION_TYPES, PRIVACY_TYPES, RELATIONS } from "@features/trust-safety";
import { Badge, Card } from "@core/ui";
import { letterFields, letterKind, letterStatus } from "../domain/legal-letter";
import type { LegalLetter } from "../server/fair-decisions";
import { legalSetAction } from "../services/legal-set-action";
import { when } from "./bits";
import { ReasonForm } from "./reason-form";

const CHOICES = {
  type: Object.fromEntries([...PRIVACY_TYPES, ...CORRECTION_TYPES]),
  relation: Object.fromEntries(RELATIONS),
};
const OPEN_BUTTONS = [
  { value: "in_review", label: "In review" },
  { value: "done", label: "Done", variant: "primary" as const },
  { value: "refused", label: "Refused", variant: "danger" as const, confirm: "Tap again to refuse" },
  { value: "spam", label: "Spam", variant: "danger" as const, confirm: "Tap again for spam" },
];

export function LegalLetterCard({ letter, open }: { letter: LegalLetter; open: boolean }) {
  const buttons = open ? OPEN_BUTTONS.filter((b) => b.value !== letter.status) : [{ value: "in_review", label: "Open it again" }];
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[17px]">{letterKind(letter.kind)}</h2>
        <Badge>{letterStatus(letter.status)}</Badge>
        {letter.late && <Badge tone="danger">Late, nobody has looked at it yet</Badge>}
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[max-content_1fr]">
        <dt className="font-semibold">From</dt>
        <dd className="long-text">
          {letter.email}
          {letter.member_no != null && <> · <Link href={`/admin/members/${letter.member_no}`} className="inline-flex min-h-11 items-center">Member #{letter.member_no}</Link></>}
        </dd>
        <dt className="font-semibold">Sent</dt><dd className="tabular-nums">{when(letter.created_at)}</dd>
        {letterFields(letter.payload, CHOICES).map((f) => (
          <div key={f.key} className="contents">
            <dt className="font-semibold">{f.label}</dt>
            <dd className="whitespace-pre-wrap long-text">
              {f.href ? <a href={f.href} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center">{f.value}</a> : f.value}
            </dd>
          </div>
        ))}
        {letter.admin_note && <><dt className="font-semibold">Staff note</dt><dd className="whitespace-pre-wrap long-text">{letter.admin_note}</dd></>}
        {letter.handled_at && <><dt className="font-semibold">Finished</dt><dd className="tabular-nums">{when(letter.handled_at)}</dd></>}
      </dl>
      <ReasonForm key={letter.status} action={legalSetAction} hidden={{ id: letter.id }} idPrefix={`l-${letter.id}`}
        reasonLabel="Staff note: what was done, or why" reasonHint="Needed for every button. Staff only, saved in the log." buttons={buttons} />
    </Card>
  );
}
