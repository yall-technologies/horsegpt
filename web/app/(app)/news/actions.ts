"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { refreshNews } from "@/lib/data/news";
import { isTopic, safeUrl } from "@/lib/news-core";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type NewsFormState = { error?: string; done?: string };

// Follow or unfollow a topic or a source.
export async function toggleNewsFollow(form: FormData) {
  const kind = String(form.get("kind") ?? "");
  const target = String(form.get("target") ?? "");
  const on = form.get("on") === "1";
  if (!((kind === "topic" && isTopic(target)) || (kind === "source" && UUID.test(target)))) return;
  const sb = await supabaseServer();
  if (on) await sb.from("news_follows").insert({ kind, target });
  else await sb.from("news_follows").delete().eq("kind", kind).eq("target", target);
  revalidatePath("/news", "layout");
}

// Admins: add a feed. It stays hidden from members until the first good read.
export async function addNewsSource(_: NewsFormState, form: FormData): Promise<NewsFormState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can add feeds." };
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const feed = safeUrl(String(form.get("feed_url") ?? ""), undefined, true);
  const site = String(form.get("site_url") ?? "").trim() ? safeUrl(String(form.get("site_url")), undefined, true) : null;
  const kind = form.get("kind") === "podcast" ? "podcast" : "publication";
  const topics = form.getAll("topics").map(String).filter(isTopic).slice(0, 8);
  if (name.length < 2) return { error: "Give the feed a name." };
  if (!feed) return { error: "The feed address must start with https://" };
  if (String(form.get("site_url") ?? "").trim() && !site) return { error: "The website must start with https://" };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("news_sources").insert({ name, feed_url: feed, site_url: site, kind, topics }).select("id").maybeSingle();
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "That feed is already on the list." : "The feed wasn't saved. Try again." };
  if (data?.id) await refreshNews(data.id as string);
  revalidatePath("/news", "layout");
  return { done: `${name} was added. If the first read worked, its headlines are on the News page now.` };
}

// Admins: check a feed now, or turn it off / on.
export async function adminSourceAction(form: FormData) {
  const me = await getMe();
  if (!me?.isAdmin) return;
  const id = String(form.get("id") ?? "");
  const what = String(form.get("what") ?? "");
  if (!UUID.test(id)) return;
  const sb = await supabaseServer();
  if (what === "check") await refreshNews(id);
  else if (what === "off") await sb.from("news_sources").update({ status: "off" }).eq("id", id);
  else if (what === "on") {
    await sb.from("news_sources").update({ status: "unchecked" }).eq("id", id);
    await refreshNews(id);
  }
  revalidatePath("/news", "layout");
}
