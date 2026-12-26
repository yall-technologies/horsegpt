"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text, whole } from "../domain/form-parts";

/** One yes or no by staff. The database checks that they are staff and logs it with the reason. */
export const decide: BizAction = async (_, f) => {
  const yes = f.get("yes") === "yes";
  if (!isId(text(f, "id"))) return STALE;
  return told(await send("admin_biz_decide", { p_kind: text(f, "kind"), p_id: text(f, "id"), p_yes: yes, p_reason: text(f, "reason") }), yes ? "Done: yes." : "Done: no.");
};
export const saveWord: BizAction = async (_, f) => {
  const split = (key: string) => text(f, key).split(",").map((s) => s.trim()).filter(Boolean);
  if (!text(f, "reason")) return no("Say why first. It goes in the record.");
  const label = text(f, "label");
  return told(await send("admin_biz_term", { p: {
    id: text(f, "id"), list: text(f, "list"), key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), label, sort: whole(f, "sort"), ...(f.has("state") ? { state: text(f, "state") } : {}),
    ...(f.has("fits") ? { fits: split("fits") } : {}), ...(f.has("fields") ? { fields: split("fields") } : {}), reason: text(f, "reason"),
  } }), "Saved.");
};
export const addSponsor: BizAction = async (_, f) => told(await send("admin_sponsor_add", { p_slug: text(f, "slug").replace(/^.*\/profiles\//, ""), p_kind: text(f, "fits"), p_state: text(f, "state"), p_until: text(f, "until") || null, p_reason: text(f, "reason") }), "Added. It shows above matching searches, marked Sponsored.");
