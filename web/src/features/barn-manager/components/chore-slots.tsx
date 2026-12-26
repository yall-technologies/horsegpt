import type { ReactNode } from "react";
import { Photo } from "@core/ui";
import { barnChores, type Chore } from "../data/chores";
import { fileLinks } from "../data/files";
import { optionsFor } from "../data/options";
import { count, dollars, dots } from "../domain/say";
import { FormButton } from "./form-button";
import { TapButton } from "./tap-button";

export type ChoreSlot = { node: ReactNode; /** This chore asks for a count or a photo, so its own Done button is the one to use. */ asks: boolean };
const DAYS = 30;
export const choreKey = (eventId: string, at: string) => `${eventId}${Date.parse(at)}`;

/** What each chore on the team page shows below its title: where, how many are done, the photo, and the buttons. */
export async function choreSlots(barn: string, tz: string, { edit, money }: { edit: boolean; money: boolean }): Promise<Record<string, ChoreSlot>> {
  const [chores, options] = await Promise.all([barnChores(barn, tz, DAYS), optionsFor(barn, ["places", "clients"])]);
  const photos = await fileLinks(chores.rows.flatMap((c) => c.reports.map((r) => r.photo_path)));
  const one = (c: Chore) => {
    const did = c.reports.reduce((n, r) => n + (r.count_done ?? 0), 0), args = { event: c.eventId, occurs_at: c.originalAt };
    const asks = Boolean(c.more?.count_total || c.more?.needs_photo);
    const said = dots(options.places.find((p) => p.value === c.more?.place_id)?.label, c.more?.count_total && `${did} of ${c.more.count_total} done`, c.more?.needs_photo && "needs a photo", c.more?.for_kids && `for kids${c.more.points ? `, ${count(c.more.points, "point")}` : ""}`, c.more?.charge_cents && `${dollars(Number(c.more.charge_cents))} to ${options.clients.find((p) => p.value === c.more?.client_user_id)?.label ?? "a client"}`, c.state === "doing" && "being done now");
    const shots = c.reports.flatMap((r) => photos[r.photo_path ?? ""] ?? []);
    return (
      <div key={choreKey(c.eventId, c.originalAt)} className="grid gap-2">
        {said && <p className="long-text text-[15px]">{said}</p>}
        {shots.length > 0 && <div className="flex gap-2 overflow-x-auto">{shots.map((s) => <Photo key={s} src={s} alt={`Photo of ${c.title}`} className="h-24 w-24 rounded-[12px] border border-line object-cover" />)}</div>}
        <div className="flex flex-wrap gap-2">
          {asks && c.state !== "done" && <FormButton form="choreReport" barn={barn} carry={{ ...args, state: "done" }} label="Done" variant="primary" icon="check" about={c.title} />}
          {c.state === "todo" && <TapButton act="choreStart" args={args} label="Start" variant="ghost" about={c.title} />}
          {edit && <FormButton form={money ? "choreMorePriced" : "choreMore"} barn={barn} options={options} carry={{ event_id: c.eventId }} values={c.more ?? undefined} label="Place, count and photo" variant="ghost" about={c.title} />}
        </div>
      </div>
    );
  };
  return Object.fromEntries(chores.rows.map((c) => [choreKey(c.eventId, c.originalAt), { node: one(c), asks: Boolean(c.more?.count_total || c.more?.needs_photo) }]));
}
