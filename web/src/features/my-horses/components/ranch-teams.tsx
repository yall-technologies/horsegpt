import { roleName } from "@/lib/people";
import type { RanchTeam } from "../services/load-ranch-teams";

/** Everyone on the team of the ranch that owns the horse, each with their role there. */
export const RanchTeams = ({ teams }: { teams: RanchTeam[] }) => teams.map((t) => (
  <section key={t.id} aria-labelledby={`team-${t.id}`} className="grid gap-3" data-testid="ranch-team">
    <h2 id={`team-${t.id}`} className="long-text">{t.name} team</h2>
    <p>Everyone who works with this horse through {t.name}.</p>
    <ul className="grid divide-y divide-line rounded-[16px] border border-line bg-card px-4">
      {t.people.map((p) => <li key={p.id} className="flex min-h-14 items-center justify-between gap-4 py-2"><span className="font-semibold long-text">{p.name}</span><span className="shrink-0 text-muted">{roleName(p.role)}{p.status === "invited" ? ", invited" : ""}</span></li>)}
    </ul>
  </section>
));
