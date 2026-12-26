import { Badge, Card } from "@core/ui";
import { ROLE_WORD, refundWords } from "../domain/staff-people";
import type { StaffRow } from "../server/staff";
import { staffPersonRemoveAction } from "../services/staff-person-remove-action";
import { staffPersonSaveAction } from "../services/staff-person-save-action";
import { day } from "./bits";
import { ReasonForm } from "./reason-form";
import { StaffFields } from "./staff-fields";

export function StaffPerson({ p, usual, memberNo, canChange, isMe }: {
  p: StaffRow; usual: number | null; memberNo: number | null; canChange: boolean; isMe: boolean;
}) {
  const id = `staff-${p.user_id}`;
  return (
    <Card className="grid gap-2 text-[15px]">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold long-text">{p.name}</span>
        <Badge tone={p.role === "owner" ? "teal" : "neutral"}>{ROLE_WORD[p.role] ?? "helper"}</Badge>
        {isMe && <span className="text-muted">This is you</span>}
      </p>
      {p.email && <p className="text-muted long-text">{p.email}</p>}
      <p>May refund: {refundWords(p.role, p.refund_limit_cents, usual)}</p>
      <p className="text-muted">On staff since {day(p.granted_at)}{memberNo != null && `, member #${memberNo}`}</p>
      {canChange && !isMe && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Change or remove {p.name}</summary>
          <div className="grid gap-4 pt-2">
            {memberNo != null && (
              <ReasonForm action={staffPersonSaveAction} hidden={{ member_no: String(memberNo) }} idPrefix={`${id}-save`}
                buttons={[{ value: "save", label: "Save changes", variant: "primary" }]}>
                <StaffFields id={id} role={p.role} refundCents={p.refund_limit_cents} />
              </ReasonForm>
            )}
            <ReasonForm action={staffPersonRemoveAction} hidden={{ user_id: p.user_id }} idPrefix={`${id}-remove`}
              buttons={[{ value: "remove", label: "Remove from staff", variant: "danger", confirm: "Tap again to remove" }]} />
          </div>
        </details>
      )}
    </Card>
  );
}
