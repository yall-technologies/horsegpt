"use server";
import { parseOpenTimes } from "@/lib/booking-core";
import { getMe } from "@core/supabase/server";
import { bizPage } from "../data/pages";
import { bizChanged, isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { dropPhoto, storePhotos } from "../data/photos";
import { boxes, list, money, text, whole } from "../domain/form-parts";

const PHOTOS_AT_ONCE = 5;
const save = (page: string, p: Record<string, unknown>) => send("biz_save", { p_page: page, p });
const put = (page: string, kind: string, p: Record<string, unknown>) => send<string>("biz_put", { p_page: page, p_kind: kind, p });

/** Taking clients, what kind of business, its words and how it takes money. */
export const saveBasics: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await save(page, {
    ...boxes(f, ["accepting", "accepting_note"]), categories: list(f, "categories"), tags: list(f, "tags"), pays: list(f, "pays"),
    since_year: whole(f, "since_year"), takes_quotes: f.get("takes_quotes") === "on", closed: f.get("closed") === "on",
  }), "Saved. It's on your page now.");
};

/** Phone, email, address, how far it travels and what to keep off the page. */
export const saveContact: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const comes = f.get("comes_to_you") === "on";
  if (comes && !whole(f, "area_miles")) return no("How many miles do you travel? Put a number, like 60.");
  return told(await save(page, { ...boxes(f, ["phone", "email", "address", "area_note"]), comes_to_you: comes, area_miles: whole(f, "area_miles"), hidden_facts: list(f, "hidden_facts") }), "Saved. It's on your page now.");
};

export const saveHours: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const days = Array.from({ length: 7 }, (_x, d) => f.get(`day_${d}`)).some(Boolean);
  const times = days ? parseOpenTimes(f) : { ok: true as const, times: [] };
  if (!times.ok) return no(times.error);
  return told(await save(page, { hours: times.times, tz: text(f, "tz"), hours_note: text(f, "hours_note") }), days ? "Hours saved." : "Hours taken off your page.");
};

/** A goal only the business sees, and answers it can send with one tap. */
export const saveGoal: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await save(page, { goal: text(f, "goal"), goal_count: whole(f, "goal_count") }), "Saved. Only you can see it.");
};
export const saveReplies: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await save(page, { replies: text(f, "replies").split("\n").map((l) => l.trim()).filter(Boolean) }), "Saved. They show under each new request.");
};

export const saveService: BizAction = async (_, f) => {
  const page = text(f, "page"), from = money(f, "price"), to = money(f, "price_to");
  if (!isId(page)) return STALE;
  if (!from.ok) return no(from.error);
  if (!to.ok) return no(to.error);
  if (to.value !== null && (from.value === null || to.value < from.value)) return no("The higher price has to be more than the first one.");
  return told(await put(page, "service", { ...boxes(f, ["id", "name", "details", "unit", "offer"]), price_cents: from.value, price_to_cents: to.value, sort: whole(f, "sort") }), "Saved.");
};
export const savePlace: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await put(text(f, "page"), "place", boxes(f, ["id", "label", "address", "city", "state", "phone"])), "Saved.") : STALE);
export const savePaper: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await put(text(f, "page"), "paper", boxes(f, ["id", "kind", "name", "issuer", "number", "runs_out"])), "Saved. We remind you before it runs out.") : STALE);
export const saveDeal: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await put(text(f, "page"), "deal", boxes(f, ["id", "title", "details", "ends_on"])), "Saved. It comes off by itself after its last day.") : STALE);
export const saveDay: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await put(text(f, "page"), "day", { ...boxes(f, ["day", "area", "state", "note"]), spots: whole(f, "spots") }), "Saved. People near there can ask for a spot.") : STALE);

export const addPhotos: BizAction = async (_, f) => {
  const page = text(f, "page"), me = await getMe();
  if (!isId(page) || !me) return STALE;
  if (!(await bizPage(page))?.runs) return no("Only the business can add photos here.");
  const stored = await storePhotos(me.userId, f, "photos", PHOTOS_AT_ONCE);
  if (!stored.ok) return no(stored.error);
  if (!stored.data.length) return no("Pick a photo first.");
  for (const [i, path] of stored.data.entries()) {
    const r = await put(page, "photo", { path, caption: text(f, "caption") });
    if (!r.ok) {
      await Promise.all(stored.data.slice(i).map(dropPhoto));
      bizChanged();
      return no(i ? `${i} saved, then it stopped: ${r.error}` : r.error);
    }
  }
  bizChanged();
  return { ok: true, message: stored.data.length === 1 ? "Photo added." : `${stored.data.length} photos added.` };
};

export const takeOff: BizAction = async (_, f) => {
  const page = text(f, "page"), id = text(f, "id");
  if (!isId(page) || !isId(id)) return STALE;
  const r = await send<string | null>("biz_drop", { p_page: page, p_kind: text(f, "kind"), p_id: id });
  if (r.ok && r.data) await dropPhoto(r.data);
  return told(r, "Taken off your page.");
};

export const answerFix: BizAction = async (_, f) => {
  const use = f.get("use") === "yes";
  return isId(text(f, "id")) ? told(await send("biz_edit_decide", { p_edit: text(f, "id"), p_use: use }), use ? "Used. Your page is changed." : "Left as it was.") : STALE;
};

/** A word that isn't on the list yet: it works on this page now, for everybody once staff agree. */
export const proposeWord: BizAction = async (_, f) => told(await send("biz_term_propose", { p_list: text(f, "list"), p_label: text(f, "label") }), "Added to your list. Tick it and save. Other businesses can use it once staff agree.");

