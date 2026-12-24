import type { Metadata } from "next";
import Link from "next/link";
import { CogginsNote } from "@/components/care/coggins-note";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { barnTeam, myBarns } from "@/lib/data/barn-team";
import { barnHorses, listBarnInvoices, listBoardPlans } from "@/lib/data/invoices";
import { money } from "@/lib/invoices";

// Client list for a boarding or training barn: every client on the barn team with their horses on board, monthly
// board, what they owe now, what they've paid this year and their last invoice. Built from the barn's own team,
// board plans and invoices (no separate customer table), so it's always in step with billing.
export const metadata: Metadata = { title: "Clients" };

export default async function BarnClients() {
  const mine = await myBarns();
  const barns = mine.rows.filter((b) => b.can_see_money);
  const barn = barns[0];
  if (mine.state === "error") return <ErrorState title="Couldn't load your barns" body="Try again in a minute." />;
  const [team, plans, inv, horses] = barn
    ? await Promise.all([barnTeam(barn.barn_id), listBoardPlans(barn.barn_id), listBarnInvoices(barn.barn_id), barnHorses(barn.barn_id)])
    : [null, null, null, []];
  const horseName = new Map(horses.map((h) => [h.id, h.name]));
  const year = new Date().getUTCFullYear().toString();
  const rows = (team?.rows ?? []).filter((m) => m.role === "client").map((m) => {
    const myPlans = (plans?.rows ?? []).filter((p) => p.clientUserId === m.user_id && !p.endsOn);
    const myInv = (inv?.rows ?? []).filter((i) => i.clientUserId === m.user_id && i.status !== "void");
    const owed = myInv.filter((i) => i.status === "sent" || i.status === "overdue").reduce((n, i) => n + i.totalCents, 0);
    const paid = myInv.filter((i) => i.status === "paid" && (i.paidOn ?? "").startsWith(year)).reduce((n, i) => n + i.totalCents, 0);
    const last = myInv[0];
    const onTeamHorses = m.all_horses ? ["All horses"] : m.horse_ids.map((id) => horseName.get(id)).filter((x): x is string => !!x);
    return {
      id: m.user_id, name: m.display_name, joined: m.accepted_at, overdue: myInv.some((i) => i.status === "overdue"),
      board: myPlans.map((p) => `${horseName.get(p.animalId) ?? "Horse"}: ${p.description} ${money(p.monthlyCents)}/mo`),
      monthly: myPlans.reduce((n, p) => n + p.monthlyCents, 0), owed, paid, last, horses: onTeamHorses,
    };
  }).sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name));
  const totalMonthly = rows.reduce((n, r) => n + r.monthly, 0);
  const totalOwed = rows.reduce((n, r) => n + r.owed, 0);

  return (
    <>
      <PageHeader title="Clients" sub="Everyone who boards, trains or takes lessons with your barn: horses, board, what they owe and what they've paid." />
      <BarnTabs current="clients" />
      {!barn && <EmptyState title="No barn where you handle money" body="Clients show here for a barn where you're the owner or have money access." action={{ label: "Barn care", href: "/barn" }} />}
      {barn && (
        <div className="grid gap-4">
          <CogginsNote horses={horses} why="These horses need a current negative Coggins on file to board here safely." />
          <p className="text-[15px] text-muted">{barn.name} · {rows.length} {rows.length === 1 ? "client" : "clients"} · board {money(totalMonthly)} a month · owed now {money(totalOwed)}</p>
          {!rows.length && <EmptyState title="No clients yet" body="Add a client on Team and chores (role: client). Then give them a board plan on Billing." action={{ label: "Team and chores", href: "/barn/team" }} />}
          {rows.length > 0 && (
            <ul className="grid gap-3">
              {rows.map((r) => (
                <li key={r.id} className="grid gap-1.5 rounded-[14px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[17px] font-semibold">{r.name}</span>
                    {r.overdue && <Badge tone="warn">Overdue</Badge>}
                    {!r.joined && <Badge>Invited</Badge>}
                  </div>
                  <p className="text-[15px]">Horses: {r.horses.length ? r.horses.join(", ") : "none picked"}</p>
                  {r.board.length > 0 && <p className="text-[15px]">Board: {r.board.join("; ")}</p>}
                  <p className="num text-[15px]">Owes now {money(r.owed)} · paid {money(r.paid)} in {year}</p>
                  {r.last && <p className="text-[14px] text-muted">Last invoice {r.last.number ?? ""} · {r.last.status} · {money(r.last.totalCents)}</p>}
                </li>
              ))}
            </ul>
          )}
          <p className="text-[15px]"><Link href="/barn/billing">Billing</Link> makes and sends the invoices. <Link href="/book/manage">Take bookings</Link> lists who booked lessons and stalls.</p>
        </div>
      )}
    </>
  );
}
