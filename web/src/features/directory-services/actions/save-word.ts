"use server";
import { no, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text, whole } from "../domain/form-parts";

export const saveWord: BizAction = async (_, f) => {
  const split = (key: string) => text(f, key).split(",").map((s) => s.trim()).filter(Boolean);
  if (!text(f, "reason")) return no("Say why first. It goes in the record.");
  const label = text(f, "label");
  return told(await send("admin_biz_term", { p: {
    id: text(f, "id"), list: text(f, "list"), key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), label, sort: whole(f, "sort"), ...(f.has("state") ? { state: text(f, "state") } : {}),
    ...(f.has("fits") ? { fits: split("fits") } : {}), ...(f.has("fields") ? { fields: split("fields") } : {}), reason: text(f, "reason"),
  } }), "Saved.");
};
