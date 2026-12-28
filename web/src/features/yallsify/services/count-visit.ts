import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { cameFrom, isBot } from "../domain/came-from";

/** Counts one opening of a website, after the page is sent. Nothing about the visitor is kept. */
export async function countVisit(slug: string, from: string | undefined): Promise<void> {
  const h = await headers();
  const early = h.has("next-router-prefetch") || [h.get("purpose"), h.get("sec-purpose")].some((v) => v?.startsWith("prefetch"));
  if (early || isBot(h.get("user-agent"))) return;
  const source = cameFrom(from, h.get("referer"));
  after(async () => {
    const { error } = (await supabaseService()?.rpc("site_visit", { p_slug: slug, p_from: source })) ?? {};
    if (error) console.error("site_visit", error.message);
  });
}
