"use server";
import { longDate } from "@/lib/care-dates";
import { createHaulPost } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { editHaulPost } from "../data/haul-requests";
import { no, type FormResult } from "../domain/form";
import { refresh, readPost } from "../server/haul-shared";

export async function postHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const read = await readPost(f);
  if (typeof read === "string") return no(read);
  const { post, extras } = read;
  const r = await createHaulPost(post);
  if (!r.ok) return no(r.error);
  const extra = Object.values(extras).some((v) => v !== null) ? await editHaulPost(r.id, extras) : null;
  refresh();
  const said = `Posted: ${post.kind === "have_room" ? "room" : "a ride needed"} from ${stateName(post.fromState)} to ${stateName(post.toState)}, ${longDate(post.leaveOn)}. Other members can see it now.`;
  return { ok: true, id: r.id, message: extra && !extra.ok ? `${said} The price and trailer didn't save. Add them with Edit post.` : said };
}
