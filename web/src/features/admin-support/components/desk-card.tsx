import Link from "next/link";
import { RATING_WORD } from "../domain/desk-view";
import { TOPIC_LABEL } from "../server/support";
import type { DeskRow } from "../server/support-desk";
import { StatusBadge, when } from "./bits";
import { DeskBadges } from "./desk-badges";

export function DeskCard({ t }: { t: DeskRow }) {
  return (
    <li>
      <Link href={`/admin/support/${t.id}`} className="grid min-h-11 gap-1.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
        <span className="flex flex-wrap items-start justify-between gap-2">
          <span className="min-w-0 flex-1 font-semibold long-text">{t.subject || "No subject"}</span>
          <StatusBadge status={t.status} />
        </span>
        <span className="text-[15px] long-text">
          {t.member_name ?? "Member not known"}{t.member_no != null && <span className="tabular-nums"> #{t.member_no}</span>} · {TOPIC_LABEL[t.topic] ?? "Something else"}
        </span>
        <DeskBadges t={t} />
        <span className="text-[14px] text-muted">
          {t.assigned_to ? `Given to ${t.assigned_name ?? "a staff member"}` : "Given to nobody"} · Last change <span className="tabular-nums">{when(t.updated_at ?? t.created_at)}</span>
          {t.rating && ` · Rated ${RATING_WORD[t.rating] ?? ""}`}
        </span>
      </Link>
    </li>
  );
}
