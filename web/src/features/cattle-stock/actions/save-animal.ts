"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isYmd } from "@/lib/care-dates";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { id, say, text, whole, type FormResult } from "../domain/form";
import { keyFor } from "../domain/words";
import { after } from "../services/after";

const month = (raw: string) => (/^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : raw);
function readAnimal(f: FormData): Record<string, unknown> | string {
  const tag = text(f, "tag", TEXT.tag), born = month(text(f, "born")), bought = text(f, "bought_on");
  const kind = keyFor("kind", text(f, "kind_typed", TEXT.word) || text(f, "kind")), use = keyFor("use", text(f, "use_typed", TEXT.word) || text(f, "use")), sex = keyFor("sex", text(f, "sex_typed", TEXT.word) || text(f, "sex"));
  const weight = whole(f, "weight", 1, WIDE.weight), runs = whole(f, "max_runs", 1, WIDE.runsADay);
  if (!tag) return "Type its tag or ear tag number.";
  if (!kind.key) return "Pick what kind of animal it is.";
  if (kind.key === "other" && !kind.other) return "Type what kind of animal it is.";
  if (born && !isYmd(born)) return "Pick the month it was born, or leave it empty.";
  if (bought && !isYmd(bought)) return "Pick the day you bought it, or leave it empty.";
  if (Number.isNaN(weight)) return `Weight is in pounds, 1 to ${WIDE.weight.toLocaleString("en-US")}.`;
  if (Number.isNaN(runs)) return `Most runs a day is a number from 1 to ${WIDE.runsADay}.`;
  const t = (k: string, max: number = TEXT.line) => text(f, k, max) || null;
  return {
    ...(f.get("for_sale_asked") ? { for_sale: f.get("for_sale") === "on" } : {}),
    tag, kind: kind.key, kind_other: kind.other, use_for: use.key, use_other: use.other, sex: sex.key, sex_other: sex.other, born_on: born || null, bought_on: bought || null, bought_from: t("bought_from"), weight_lb: weight, max_runs_per_day: runs,
    name: t("name", TEXT.name), official_id: t("official_id", TEXT.word), breed: t("breed", TEXT.word), color: t("color", TEXT.word), notes: t("notes", TEXT.notes), barn_id: id(f, "barn"), brand_id: id(f, "brand"),
    sire_id: id(f, "sire"), dam_id: id(f, "dam"), sire_name: id(f, "sire") ? null : t("sire_name", TEXT.name), dam_name: id(f, "dam") ? null : t("dam_name", TEXT.name),
  };
}
/** Adds an animal, or saves its details when the form names one. */
export async function saveAnimalAction(_: FormResult, f: FormData): Promise<FormResult> {
  const p = readAnimal(f), stock = id(f, "id"), herd = id(f, "herd");
  if (typeof p === "string") return say(false, p);
  const r = await change<string>("stock_save", { p_id: stock, p });
  if (!r.ok || stock) return after(r, `Saved ${p.tag}.`);
  const put = herd ? await change("stock_herd_put", { p_herd: herd, p_ids: [r.id], p_in: true }) : null;
  revalidatePath("/stock", "layout");
  redirect(`/stock/${r.id}?added=${put && !put.ok ? "alone" : "1"}`);
}
