"use client";
import { useState } from "react";
import { TEAM_ROLES, type TeamPageRow } from "../domain/invite-program";

/** Optional: the person joins the team of one of your pages the moment they sign up. */
export function TeamChoice({ pages }: { pages: TeamPageRow[] }) {
  const [page, setPage] = useState("");
  if (pages.length === 0) return null;
  const box = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="field"><label htmlFor="team_page">Add them to a team <span className="font-normal text-muted">(optional)</span></label>
        <select id="team_page" name="team_page" value={page} onChange={(e) => setPage(e.target.value)} className={box}>
          <option value="">No team</option>{pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></div>
      {page && <div className="field"><label htmlFor="team_role">What they do</label>
        <select id="team_role" name="team_role" defaultValue="staff" className={box}>
          {Object.entries(TEAM_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></div>}
    </div>
  );
}
