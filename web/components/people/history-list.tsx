import { pct, roleName, shortDate } from "@/lib/people";
import type { HistoryRow } from "@/lib/data/page-people";
import { EmptyState } from "@core/ui";

// Every change to a page's people, with who, when and proof (R29). Never deleted; people who leave keep their name.
export function historyTitle(h: HistoryRow, what: string) {
  const who = h.subject_name ?? h.actor_name ?? "Someone";
  const role = h.role ? roleName(h.role).toLowerCase() : "";
  switch (h.action) {
    case "accepted": return h.role === "owner" && h.share_after != null ? `${who} accepted ${pct(h.share_after)} ownership` : `${who} became ${role || "part of the page"}`;
    case "invited": return `${h.actor_name ?? "An owner"} invited ${who}${role ? ` as ${role}` : ""}`;
    case "declined": return `${who} declined${role ? ` to be ${role}` : ""}`;
    case "expired": return `Invite for ${who} ran out`;
    case "cancelled": return `Invite for ${who} was cancelled`;
    case "removed": return `${who} was removed${role ? ` as ${role}` : ""}`;
    case "left": return `${who} left${role ? ` as ${role}` : ""}`;
    case "change_sent": return `${h.actor_name ?? "An owner"} sent an owner change`;
    case "share_changed": return `${who}'s share changed`;
    case "sold": return `${what} was sold to ${who}`;
    case "lease_started": return `${who} started a lease`;
    case "lease_ended": return `${who}'s lease ended`;
    case "listed": return `${who} listed as ${role}`;
    case "breeder_set": return "Breeder set from registration papers";
    case "claimed": return `${who} claimed ${what}`;
    case "primary_changed": return `${who} became Primary contact`;
    case "access_changed": return `${who} can now: ${h.note ?? "a new access level"}`;
    case "dispute_opened": return "Disputed: evidence under review";
    case "dispute_settled": return "Dispute settled";
    default: return `${who}: ${h.action.replace(/_/g, " ")}`;
  }
}

function detail(h: HistoryRow) {
  const bits = [shortDate(h.at)];
  if (h.action === "change_sent" || h.action === "share_changed") {
    if (h.share_before != null && h.share_after != null) bits.push(`${h.subject_name ? `${h.subject_name.split(" ")[0]} ` : ""}${pct(h.share_before)} → ${pct(h.share_after)}`);
  }
  if (h.approved_by?.length) bits.push(`approved by ${h.approved_by.join(" and ")}`);
  if (h.action === "breeder_set" && h.subject_name) bits.push(h.subject_name);
  if (h.note && h.action !== "access_changed") bits.push(h.note);
  if (h.has_document) bits.push("proof attached");
  return bits.filter(Boolean).join(" · ");
}

export function HistoryList({ rows, load, what }: { rows: HistoryRow[]; load: "ok" | "missing" | "error"; what: string }) {
  if (load === "error") return <p role="alert" className="error-box">The history didn&rsquo;t load. Reload the page to try again. Nothing in it is ever deleted.</p>;
  if (rows.length === 0) {
    return <EmptyState icon="clock" title="No changes yet"
      body={load === "missing" ? "The history of who joined, left, bought and sold isn't switched on yet." : `When someone joins, leaves, buys or sells, it shows here with the date and who said yes.`} />;
  }
  return (
    <ol className="ml-2 grid gap-4 border-l-2 border-line pl-5">
      {rows.map((h) => (
        <li key={h.id} className="relative">
          <span aria-hidden="true" className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal" />
          <p className="font-semibold long-text">{historyTitle(h, what)}</p>
          <p className="text-[14.5px] text-muted tabular-nums long-text">{detail(h)}</p>
        </li>
      ))}
    </ol>
  );
}
