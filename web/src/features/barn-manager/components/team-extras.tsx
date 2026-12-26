import type { ReactNode } from "react";
import { readLiveFlag } from "@core/policy/live-flag";
import { barnTeam } from "@/lib/data/barn-team";
import { listOf, optionsFor } from "../data/options";
import { memberCards } from "../data/people";
import { asOptions, labelOf } from "../domain/lists";
import { dots } from "../domain/say";
import { FormButton } from "./form-button";
import { Part } from "./panel";
import { AddMember, TitlePicker } from "./title-picker";

type Who = { barn: string; owner: boolean; manage: boolean; me: string | null };
/** Only an owner may hand out the manager role; the database says the same. */
const titlesFor = async (owner: boolean) => asOptions((await listOf("titles")).filter((t) => owner || t.extra !== "manager"));

/** What each person's card on the team page shows below their role: title, locations, and the buttons to change them. */
export async function teamSlots({ barn, owner, manage, me }: Who): Promise<Record<string, ReactNode>> {
  const [team, cards, titles, options] = await Promise.all([barnTeam(barn), memberCards(barn), titlesFor(owner), optionsFor(barn, ["titles", "sites"])]);
  return Object.fromEntries(team.rows.map((t) => {
    const card = cards.find((c) => c.user_id === t.user_id);
    const sites = options.sites.filter((s) => card?.site_ids.includes(s.value)).map((s) => s.label).join(", ");
    const mayChange = manage && t.member_id && t.role !== "owner" && t.user_id !== me && (owner || t.role !== "manager");
    const said = dots(labelOf(options.titles, card?.title_key), sites, card?.notes);
    return [t.user_id, (
      <div key={t.user_id} className="grid gap-3">
        {said && <p className="long-text">{said}</p>}
        {mayChange && <TitlePicker key={card?.title_key} barn={barn} user={t.user_id} name={t.display_name} now={card?.title_key ?? ""} titles={titles} />}
        {manage && <div><FormButton form="memberCard" barn={barn} options={options} carry={{ user_id: t.user_id }} values={card} skip={["title_key"]} name={`${t.display_name}: locations and notes`} label="Locations and notes" variant="ghost" aria={`Locations and notes for ${t.display_name}`} /></div>}
      </div>
    )];
  }));
}

/** The box that adds people who are already on HorseGPT. */
export async function TeamAdd({ barn, owner, manage }: Who) {
  if (!manage || !(await readLiveFlag("barn_team_search"))) return null;
  const [titles, team] = await Promise.all([titlesFor(owner), barnTeam(barn)]);
  return (
    <Part title="Add somebody who is on HorseGPT" about="Find them by name and add them. They get a notice and can leave any time.">
      <div className="rounded-[16px] border border-line bg-card p-4"><AddMember barn={barn} titles={titles} here={team.rows.map((t) => t.user_id)} /></div>
    </Part>
  );
}
