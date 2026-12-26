import Link from "next/link";
import { Card, ErrorState } from "@core/ui";
import { RATING_WORD, staffWord } from "../domain/desk-view";
import { deskTicket, staffList } from "../server/support-desk";
import { NotOnYet } from "./bits";
import { DeskBadges } from "./desk-badges";
import { DeskSetForm } from "./desk-set-form";

// Who has this ticket, how urgent, its labels, the member and how they rated the help.
export async function DeskPanel({ id, subject }: { id: string; subject: string | null }) {
  const [desk, staff] = await Promise.all([deskTicket(id, subject), staffList()]);
  if (desk.state === "missing") return <NotOnYet what="Sorting tickets" />;
  const t = desk.row;
  if (!t || staff.state !== "ok") return <ErrorState title="Who has this ticket didn't load" body="Reload the page to try again." />;
  return (
    <Card tone="cream" className="grid content-start gap-3">
      <h2 className="text-[17px]">Who has it</h2>
      <DeskBadges t={t} />
      <p className="text-[15px] long-text">Member: {t.member_no != null
        ? <Link href={`/admin/members/${t.member_no}`} className="inline-flex min-h-11 items-center font-semibold">{t.member_name ?? "Member"} #{t.member_no}</Link>
        : (t.member_name ?? "Not known")}</p>
      {t.rating && <p className="text-[15px]">The member rated the help: <strong>{RATING_WORD[t.rating] ?? "Not known"}</strong></p>}
      <DeskSetForm id={id} assigned={t.assigned_to ?? ""} urgency={t.urgency} labels={t.labels.join(", ")}
        staff={staff.rows.map((p) => ({ id: p.user_id, name: `${p.name} (${staffWord(p.role)})` }))} />
    </Card>
  );
}
