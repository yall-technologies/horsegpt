"use server";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { pageOf } from "../data/acting-on";
import { bizChanged, isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { dropPhoto, storePhotos } from "../data/photos";
import { boxes, list, quoteLines, text, whole } from "../domain/form-parts";

const ASK_PHOTOS = 8;

export const sendAsk: BizAction = async (_, f) => {
  const me = await getMe();
  if (!me) return STALE;
  if (!text(f, "what_for")) return no("Say what you need first, like \"Reset two horses\".");
  const stored = await storePhotos(me.userId, f, "photos", ASK_PHOTOS);
  if (!stored.ok) return no(stored.error);
  const r = await send<string>("biz_ask_send", {
    p: {
      ...boxes(f, ["details", "fits", "readiness", "when_text", "city", "state", "horse_names", "travel_day"]), what: text(f, "what_for"), pages: list(f, "pages").filter(isId), horses: list(f, "horses").filter(isId),
      open_to_all: f.get("open_to_all") === "on", lat: text(f, "lat") || null, lng: text(f, "lng") || null, photos: stored.data,
    },
  });
  if (!r.ok) {
    await Promise.all(stored.data.map(dropPhoto));
    return no(r.error);
  }
  bizChanged();
  redirect(`/directory/asks/${r.data}`);
};

const SAID: Record<string, string> = { accept: "You said yes. They can see it now.", decline: "Turned down.", close: "Closed. Nobody else can send a quote." };
export const answerAsk: BizAction = async (_, f) => {
  const what = text(f, "what"), quote = text(f, "quote");
  return isId(text(f, "ask")) && SAID[what] ? told(await send("biz_ask_answer", { p_ask: text(f, "ask"), p_what: what, p_quote: quote || null }), SAID[what]) : STALE;
};

export const sendQuote: BizAction = async (_, f) => {
  const page = text(f, "page"), ask = text(f, "ask");
  if (!isId(page) || !isId(ask)) return STALE;
  if (f.get("pass") === "yes") return told(await send("biz_quote_send", { p_page: page, p_ask: ask, p: { pass: true } }), "Told them you can't take this one.");
  const lines = quoteLines(f);
  if (!lines.ok) return no(lines.error);
  return told(await send("biz_quote_send", { p_page: page, p_ask: ask, p: { lines: lines.value, ...boxes(f, ["note", "when_text", "good_until"]) } }), "Quote sent.");
};

const MOVED: Record<string, string> = { set: "Day set. They got an alert.", doing: "Marked as started.", done: "Marked as done.", paid: "Marked as paid.", off: "Called off. They got an alert.", no_show: "Marked as a no-show." };
export const moveJob: BizAction = async (_, f) => {
  const to = text(f, "to"), at = text(f, "set_for");
  if (!isId(text(f, "job")) || !MOVED[to]) return STALE;
  if (to === "set" && !at) return no("Pick the day and time first.");
  // The box sends the phone's own local time plus how far that is from UTC, so the moment is right wherever they stand.
  const when = at ? new Date(`${at}:00${text(f, "offset") || "Z"}`) : null;
  if (when && Number.isNaN(when.getTime())) return no("Pick the day and time again.");
  return told(await send("biz_job_move", { p_job: text(f, "job"), p_to: to, p_set_for: when?.toISOString() ?? null, p_note: text(f, "note") || null }), MOVED[to]);
};

export const saveClient: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  if (!text(f, "name")) return no("Add the client's name.");
  return told(await send("biz_client_save", { p_page: page, p: { ...boxes(f, ["id", "name", "phone", "email", "place", "gate_note", "note"]), every_weeks: whole(f, "every_weeks"), gone: f.get("gone") === "on" } }), "Saved. Only your business can see it.");
};

const VISIT_PHOTOS = 6;
export const saveVisit: BizAction = async (_, f) => {
  const page = text(f, "page"), me = await getMe();
  if (!isId(page) || !me) return STALE;
  const [animal, name] = [text(f, "animal"), text(f, "horse_name")];
  if (!animal && !name) return no("Which horse was it? Pick one or write the name.");
  const stored = await storePhotos(me.userId, f, "photos", VISIT_PHOTOS);
  if (!stored.ok) return no(stored.error);
  const answers = Object.fromEntries([...f.entries()].filter(([k, v]) => k.startsWith("q_") && String(v).trim()).map(([k, v]) => [k.slice(2), String(v).trim()]));
  const share = f.get("share") === "on";
  const r = await send("biz_workbook_save", { p_page: page, p: { ...boxes(f, ["id", "client", "kind", "visit_on", "next_on"]), animal, horse_name: name, answers, share, photos: [...list(f, "kept_photos"), ...stored.data] } });
  if (!r.ok) await Promise.all(stored.data.map(dropPhoto));
  return told(r, share ? "Saved and shared with your client." : "Saved. Only your business can see it.");
};
export const keepVisit: BizAction = async (_, f) => (isId(text(f, "visit")) && isId(text(f, "animal")) ? told(await send("biz_visit_keep", { p_visit: text(f, "visit"), p_animal: text(f, "animal") }), "It's in your horse's records now.") : no("Pick which horse it was."));

export const askAround: BizAction = async (_, f) => {
  const r = await send<string>("biz_want_save", { p: boxes(f, ["what", "details", "fits", "city", "state"]) });
  if (!r.ok) return no(r.error);
  bizChanged();
  redirect(`/directory/ask-around/${r.data}`);
};
export const closeWant: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_want_save", { p: { close: text(f, "id") } }), "Closed.") : STALE);
export const recommend: BizAction = async (_, f) => {
  const page = await pageOf(f);
  if (!isId(text(f, "want")) || !page) return no("Pick a business first.");
  return told(await send("biz_want_answer", { p_want: text(f, "want"), p_page: page, p_note: text(f, "note") || null }), "Thank you. They can see it now.");
};
