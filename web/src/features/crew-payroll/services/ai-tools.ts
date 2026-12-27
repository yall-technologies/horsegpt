import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { readLiveFlag } from "@core/policy/live-flag";
import { inBook, type Book } from "@features/money";
import { pickBook } from "@features/money/server";
import { LIST } from "../config/limits";
import { toPay, type UnpaidWork } from "../domain/to-pay";
import { loadHours } from "./load-hours";

type Cite = (label: string, href: string) => number;
type Hand = { id: string; name: string; pay_by: string };
const NOT_LOADED = { error: "The hours didn't load. Say so, and don't guess." };

async function onePlace(book: Book, cite: Cite) {
  const { sb } = await db(), crew = sb.from("money_crew").select("id,name,pay_by");
  const people = await loadRows<Hand>((book.barnId ? crew.eq("barn_id", book.barnId) : crew.is("barn_id", null).eq("created_by", book.ownerId)).order("name").limit(LIST.people));
  const ids = people.rows.map((p) => p.id);
  const [work, clock] = await Promise.all([
    ids.length ? loadRows<UnpaidWork>(sb.from("money_work").select("crew_id,qty,amount_cents").in("crew_id", ids).is("run_id", null).limit(LIST.hours)) : null,
    book.barnId ? loadHours(book, undefined) : null,
  ]);
  if (people.state !== "ok" || (work && work.state !== "ok") || clock?.failed) return null;
  const rows = clock?.people.flatMap(([, h]) => h) ?? [];
  return { place: book.name, clock_looked_at: clock ? { from: clock.first, through: clock.last } : null, people: toPay(people.rows, work?.rows ?? [], rows), source: cite(`Pay runs, ${book.name}`, inBook("/crew/pay-run", book)) };
}

/** What the AI can say about unpaid crew hours. It reads only what the member's own money access lets them read, and an admin turns it on under AI tools. */
export function crewPayTools(cite: Cite): ToolSet {
  return {
    hours_to_pay: tool({
      description: "Crew hours and other work the member still has to pay, by place and person, and clocked hours waiting for their yes. Use for 'who do I owe pay' or 'how many hours are waiting'. Amounts leave out overtime and tax: a pay run at /crew/pay-run works out overtime. It pays nobody and says yes to nothing.",
      inputSchema: z.object({}),
      execute: async () => {
        if (!(await readLiveFlag("app_crewpay"))) return { error: "CrewPay is switched off right now." };
        const { books } = await pickBook(undefined);
        const places = await Promise.all(books.filter((b) => b.canChange).map((b) => onePlace(b, cite)));
        if (places.some((p) => !p)) return NOT_LOADED;
        return { places, overtime_left_out: true };
      },
    }),
  };
}
