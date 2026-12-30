import "server-only";
import { ask } from "./call";
import { photoLinks } from "./photos";
import type { Client, Job, MyAsk, Numbers, ProAsk, Visit } from "../domain/types";

export const myAsks = (id: string | null = null) => ask<MyAsk>("my_asks", { p_ask: id });
export const asksFor = (page: string, id: string | null = null) => ask<ProAsk>("biz_asks_for", { p_page: page, p_ask: id });
export const jobsOf = (page: string | null) => ask<Job>("biz_jobs_of", { p_page: page });
export const clientsOf = (page: string, id: string | null = null) => ask<Client>("biz_clients_of", { p_page: page, p_client: id });
export async function visitsOf(page: string | null, client: string | null = null) {
  const r = await ask<Visit>("biz_workbooks_of", { p_page: page, p_client: client });
  return { ...r, links: await photoLinks(r.rows.flatMap((v) => v.photos), "records") };
}
export async function numbersOf(page: string, days: number): Promise<Numbers | null> {
  return (await ask<Numbers>("biz_numbers", { p_page: page, p_days: days })).rows[0] ?? null;
}
