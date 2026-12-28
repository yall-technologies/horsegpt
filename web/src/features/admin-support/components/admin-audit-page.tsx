import type { Metadata } from "next";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { ACTION_KINDS, isDay, isId } from "../domain/history-words";
import { requireAdmin } from "../server/admin";
import { amOwner } from "../server/fair-decisions";
import { HISTORY_PAGE, historyNames, historyPage, historyStaff, type HistoryFilter } from "../server/history";
import { NotOnYet } from "./bits";
import { HistoryEntry } from "./history-entry";
import { HistoryFilters } from "./history-filters";
import { HistorySaveFile } from "./history-save-file";

export const auditLogMetadata: Metadata = { title: "History" };

const SEARCH_MAX = 80;

type Asked = Partial<Record<"q" | "who" | "kind" | "from" | "to" | "before", string>>;

function filterFrom(p: Asked): HistoryFilter {
  const before = Number(p.before);
  return {
    q: (p.q ?? "").trim().slice(0, SEARCH_MAX),
    who: p.who && isId(p.who) ? p.who : "",
    kind: ACTION_KINDS.some(([k]) => k === p.kind) ? p.kind! : "",
    from: isDay(p.from) ? p.from : "",
    to: isDay(p.to) ? p.to : "",
    before: Number.isSafeInteger(before) && before > 0 ? before : null,
  };
}

const href = (f: HistoryFilter, before: number) => {
  const all = { ...f, before: String(before) };
  return `/admin/audit?${new URLSearchParams(Object.entries(all).filter(([, v]) => v))}`;
};

export async function AuditLog({ searchParams }: { searchParams: Promise<Asked> }) {
  await requireAdmin();
  const f = filterFrom(await searchParams);
  const [res, staff, owner] = await Promise.all([historyPage(f), historyStaff(), amOwner()]);
  const names = await historyNames(res.rows);
  const last = res.rows.at(-1);
  const filtered = Boolean(f.q || f.who || f.kind || f.from || f.to || f.before);
  return (
    <>
      <PageHeader title="History" sub="Every staff action: who did it, when, to what, why, and what changed. Nobody can change or delete it." />
      <HistoryFilters f={f} staff={staff.rows} />
      {staff.state === "error" && <p role="status" className="mb-3 text-[15px] text-error">The staff list didn&rsquo;t load, so you can&rsquo;t pick a person right now.</p>}
      {res.state === "error" ? <ErrorState title="The history didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="The searchable history" />
        : res.rows.length === 0 ? <EmptyState icon="shield" title={filtered ? "Nothing matches" : "No staff actions yet"}
          body={filtered ? "Try fewer words or a wider range of days." : "Each decision a staff person makes is written here."} />
        : (
          <ul className="grid gap-3">
            {res.rows.map((r) => <li key={r.id}><HistoryEntry row={r} names={names} /></li>)}
          </ul>
        )}
      {last && res.rows.length === HISTORY_PAGE && <ButtonLink href={href(f, last.id)} className="mt-3">Older</ButtonLink>}
      {owner && <div className="mt-8"><HistorySaveFile /></div>}
    </>
  );
}
