import "server-only";
import { weightTapeLb, weightTapeFromCm, feedPerDay, waterGallons, dewormerDose, heightAll, foalingDates, footingUS, isYmdDate } from "@/lib/tools/calc";
import { strideCount, STRIDE_FT } from "@/lib/tools/strides";
import { barrelPayout, usd, ord } from "@/lib/tools/payout";
import { calcLink, CALC_NOTE, CalcIn } from "../domain/calc-schema";

const BARE_4 = 4;
const BARE_5 = 5;
const BARE_10 = 10;
const BARE_2_54 = 2.54;
const BARE_0_45359237 = 0.45359237;
export async function calculate(i: CalcIn): Promise<Record<string, unknown>> {
  const missing = (what: string) => ({ error: `Need ${what} to work this out. Ask the member for it.` });
        switch (i.calculator) {
          case "barrel_payout": {
            if (i.entries == null || i.entry_fee == null) return missing("the number of entries and the entry fee");
            const r = barrelPayout({ entries: i.entries, entryFee: i.entry_fee, addedMoney: i.added_money, paybackPct: i.payback_pct, divisions: i.divisions, divisionPcts: i.division_pcts, placePcts: i.place_pcts });
            if ("error" in r) return r;
            const q = new URLSearchParams({
              entries: String(Math.round(i.entries)), fee: String(i.entry_fee), added: String(i.added_money ?? 0), payback: String(i.payback_pct ?? 100),
              divisions: String(r.divisions.length), places: String(r.divisions[0]?.places.length ?? 0),
            });
            return {
              calculator: "Barrel race payout",
              answer: `Purse ${usd(r.purseCents)}. ${r.divisions.map((d) => `${d.name} ${usd(d.totalCents)}`).join(", ")}.`,
              money_per_place: r.divisions.map((d) => ({ division: d.name, division_total: usd(d.totalCents), places: d.places.map((p) => `${ord(p.place)}: ${usd(p.cents)} (${Math.round(p.pct * 100) / 100}%)`) })),
              working: r.working, assumptions_to_state: r.assumptions,
              note: "Each division's places are shown in order. State any assumption in your answer. Payouts follow the event's own rules; the show office has the final say.",
              open: { label: "Open payout calculator", href: `/tools/payout?${q}` },
            };
          }
          case "weight_tape": {
            if (i.girth == null || i.length == null) return missing("heart girth and body length");
            const cm = i.unit === "cm";
            const lb = cm ? weightTapeFromCm(i.girth, i.length) : weightTapeLb(i.girth, i.length);
            if (lb == null) return { error: "Those measurements look off for an adult horse (girth and length should be about 30 to 110 inches). Ask the member to measure again." };
            return {
              calculator: "Weight tape", answer: `About ${Math.round(lb)} lb (${Math.round(lb * BARE_0_45359237)} kg).`,
              working: [`Formula: girth x girth x length / 330, in inches`, cm ? `${i.girth} cm = ${(i.girth / BARE_2_54).toFixed(1)} in girth, ${i.length} cm = ${(i.length / BARE_2_54).toFixed(1)} in length` : `${i.girth} x ${i.girth} x ${i.length} / 330 = ${lb.toFixed(1)} lb`],
              note: `Adult horses only; a scale is better. ${CALC_NOTE}`, open: calcLink("weight"),
            };
          }
          case "hay_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const f = feedPerDay(i.weight_lb, i.pct_of_body_weight ?? 2);
            if (!f) return { error: "That weight or percent looks off. Ask the member for the numbers again. Don't guess." };
            return { calculator: "Hay per day", answer: `About ${f.chosen.toFixed(1)} lb a day (normal range ${f.min.toFixed(1)} to ${f.max.toFixed(1)} lb).`, working: [`${i.weight_lb} lb x ${i.pct_of_body_weight ?? 2}% = ${f.chosen.toFixed(1)} lb`, `Split in 2 feedings: ${f.perFeeding2.toFixed(1)} lb each; in 3: ${f.perFeeding3.toFixed(1)} lb`], note: CALC_NOTE, open: calcLink("feed") };
          }
          case "water_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const w = waterGallons(i.weight_lb, i.load ?? "rest");
            if (!w) return { error: "That weight looks off. Ask the member for the numbers again. Don't guess." };
            return { calculator: "Water per day", answer: `About ${w.low.toFixed(1)} to ${w.high.toFixed(1)} gallons a day (${i.load ?? "rest"}).`, working: [`Rule of thumb: 0.5 to 1 gallon per 100 lb, more when hot or working`], note: CALC_NOTE, open: calcLink("water") };
          }
          case "dewormer_dose": {
            if (i.weight_lb == null || i.tube_treats_lb == null) return missing("the horse's weight and how many pounds one tube treats");
            const d = dewormerDose(i.weight_lb, i.tube_treats_lb, i.tube_step_lb);
            if (!d) return { error: "Those numbers look off. Ask the member for the numbers again. Don't guess." };
            return { calculator: "Dewormer dose", answer: `Dose for ${d.setFor} lb (rounded up from ${i.weight_lb} lb): ${d.tubes} tube${d.tubes === 1 ? "" : "s"}${d.ringAt ? `, last one set at ${d.ringAt} lb` : ""}.${i.tube_step_lb === undefined ? " Marks every 250 lb were assumed: check the tube." : ""}`, working: [`Round up to the next mark: ${d.setFor} lb`, `${d.setFor} / ${i.tube_treats_lb} = ${d.fraction.toFixed(2)} tubes`], note: "The product label always wins; ask your vet about your worming plan.", open: calcLink("dewormer") };
          }
          case "height_convert": {
            const inches = i.height_in ?? (i.height_cm != null ? i.height_cm / BARE_2_54 : i.height_hands != null ? Math.floor(i.height_hands) * BARE_4 + Math.round((i.height_hands - Math.floor(i.height_hands)) * BARE_10) : null);
            if (inches == null) return missing("a height");
            const h = heightAll(inches);
            if (!h) return { error: "That height looks off. Ask the member for the numbers again. Don't guess." };
            return { calculator: "Height", answer: `${h.hands} hands = ${h.inches} inches = ${Math.round(h.cm * BARE_10) / BARE_10} cm.`, working: ["1 hand = 4 inches; 15.2 means 15 hands and 2 inches"], open: calcLink("height") };
          }
          case "foaling_date": {
            if (!i.bred_on || !isYmdDate(i.bred_on)) return missing("the breeding date as YYYY-MM-DD");
            const f = foalingDates(i.bred_on, i.last_bred_on);
            if (!f) return { error: "That date does not look right. Ask the member for the numbers again. Don't guess." };
            const today = new Date().toISOString().slice(0, BARE_10);
            return { calculator: "Foaling date", answer: `Due about ${f.due}. Common window ${f.early} to ${f.late}.`, working: [`Bred ${i.bred_on}; about 340 days on average, 320 to 370 is common`, `${f.daysFrom(today)} days since breeding as of ${today}`], note: "Mares vary a lot. Ask your vet to confirm with a pregnancy check.", open: calcLink("foaling") };
          }
          case "strides": {
            if (i.distance_ft == null) return missing("the distance in feet");
            const size = i.size ?? "horse";
            const s = strideCount(i.distance_ft, size);
            if (!s) return { error: "That distance does not look right (try 1 to 400 feet). Ask the member for the numbers again. Don't guess." };
            return { calculator: "Strides", answer: `${i.distance_ft} ft: ${s.words} (about ${s.strides} stride${s.strides === 1 ? "" : "s"}, ideal ${s.idealFt.toFixed(1)} ft).`, working: [`Stride for a ${size.replace("_", " ")}: ${STRIDE_FT[size].stride} ft, plus landing and take-off room`, `Ideal distances: ${s.table.slice(0, BARE_5).map((t) => `${t.strides} = ${t.ft.toFixed(0)} ft`).join(", ")}`], open: { label: "Open stride calculator", href: "/tools/strides" } };
          }
          case "arena_footing": {
            if (i.length_ft == null || i.width_ft == null || i.depth_in == null) return missing("arena length and width in feet and depth in inches");
            const f = footingUS(i.length_ft, i.width_ft, i.depth_in);
            if (!f) return { error: "Those measurements look off. Ask the member for the numbers again. Don't guess." };
            return { calculator: "Arena footing", answer: `About ${f.yd3.toFixed(1)} cubic yards, roughly ${f.tons.toFixed(1)} tons.`, working: [`${i.length_ft} x ${i.width_ft} ft x ${i.depth_in} in = ${f.ft3.toFixed(0)} cubic ft = ${f.yd3.toFixed(1)} cubic yd`, `At 1.35 tons per cubic yard (changes with material and wetness)`], open: calcLink("footing") };
          }
        }
  return missing("which calculator to use");
}
