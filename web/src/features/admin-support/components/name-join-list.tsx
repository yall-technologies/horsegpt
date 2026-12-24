import Link from "next/link";
import { entityHref } from "@/lib/entity-core";
import { proofLine } from "@/lib/name-proof";
import type { NameJoin } from "@/lib/names-admin";
import { undoJoinAction } from "../services/undo-join-action";
import { AdminActionForm } from "./directory-forms";

/** Names already joined to a person's page, each with its proof and an Undo. */
export function NameJoinList({ rows }: { rows: NameJoin[] }) {
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.slug} className="grid gap-2 rounded-[14px] border border-line bg-card p-3" data-testid="name-join">
          <p className="long-text"><span className="font-semibold">{r.name}</span> is on the page of <Link href={entityHref("person", r.main_slug)} className="font-semibold underline">{r.main_name}</Link></p>
          <p className="text-[14.5px] text-muted">{proofLine(r)} · joined by {r.changed_by === "nightly" ? "the nightly check" : "an admin"}, {new Date(r.changed_at).toLocaleDateString("en-US", { timeZone: "America/Denver" })}</p>
          <AdminActionForm action={undoJoinAction} submit="Undo" variant="secondary" className="grid"><input type="hidden" name="slug" value={r.slug} /></AdminActionForm>
        </li>
      ))}
    </ul>
  );
}
