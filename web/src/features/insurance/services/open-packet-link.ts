import "server-only";
import { cache } from "react";
import { supabaseService } from "@core/supabase/service";
import { requestIpHash } from "@features/crm/server";
import { LINK_CODE, PAPER_SECONDS } from "../config/cover-limits";
import type { PickKind } from "../domain/packet";

type Item = { kind: PickKind; on: string | null; title: string; words: string | null; amount_cents: number | null; path: string | null };
type Row = { from: string; ends_at: string; company: string | null; policy_no: string | null; kind: string; horse: string | null; happened_on: string; what: string; claim_no: string | null; asked_cents: number | null; note: string | null; items: Item[] };
export type LinkedPacket = Omit<Row, "items"> & { items: (Omit<Item, "path"> & { href: string | null })[] };

/** What a private packet link shows, for anyone holding it. null: it doesn't work. "down": it couldn't be checked. The code is never logged. */
export const openPacketLink = cache(async (code: string): Promise<LinkedPacket | null | "down"> => {
  if (code.length !== LINK_CODE || !/^[0-9a-f]+$/.test(code)) return null;
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("cover_by_link", { p_code: code, p_visitor: (await requestIpHash()) ?? "unknown" });
  if (error) return "down";
  if (!data) return null;
  const row = data as Row;
  const paths = row.items.flatMap((i) => (i.path ? [i.path] : []));
  const signed = paths.length ? (await svc.storage.from("records").createSignedUrls(paths, PAPER_SECONDS)).data ?? [] : [];
  const urls = new Map(signed.flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  return { ...row, items: row.items.map(({ path, ...i }) => ({ ...i, href: path ? urls.get(path) ?? null : null })) };
});
