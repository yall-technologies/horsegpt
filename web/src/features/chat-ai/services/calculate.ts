import "server-only";
import {
  weightTapeLb, weightTapeFromCm, feedPerDay, waterGallons, dewormerDose, heightAll, foalingDates, footingUS, tonsPerYd3, isYmdDate, strideCount, barrelPayout, usd, ord,
} from "@features/tools";
import { footingMetric, getUnits, loadToolsRules, tonnesPerM3 } from "@features/tools/server";
import { cmToIn, formatVolumeL, formatWeight, ftToM, galToL, inToCm, num, parseHands, type Units } from "@/lib/units-system";
import { calcLink, CALC_NOTE, CalcIn } from "../domain/calc-schema";

// The AI chat's calculator: the same functions, live Admin numbers and units as the Tools screens.
const TABLE_SHOWN = 5;
const DATE_LENGTH = 10;
const CM_DECIMALS = 10;
/** The member's US or metric choice; US when it can't be read. */
const memberUnits = (): Promise<Units> => getUnits().catch(() => "us");

export async function calculate(i: CalcIn): Promise<Record<string, unknown>> {
  const [rules, units] = await Promise.all([loadToolsRules(), memberUnits()]);
  const metric = units === "metric";
  const weight = (lb: number, places = 0) => formatWeight(lb, units, places);
  const length = (ft: number) => (metric ? `${num(ftToM(ft), 1)} m` : `${num(ft, 1)} ft`);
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
            if (lb == null) return { error: "Those measurements look off for an adult horse. Ask the member to measure again." };
            return {
              calculator: "Weight tape", answer: `About ${weight(lb)} (${formatWeight(lb, metric ? "us" : "metric")}). A tape can be off by about ${weight(rules.tapeErrorLb)} either way.`,
              working: [`Formula: girth x girth x length / 330, in inches`, cm ? `${i.girth} cm = ${num(cmToIn(i.girth), 1)} in girth, ${i.length} cm = ${num(cmToIn(i.length), 1)} in length` : `${i.girth} x ${i.girth} x ${i.length} / 330 = ${num(lb, 1)} lb`],
              note: `Adult horses only; a scale is better. ${CALC_NOTE}`, open: calcLink("weight"),
            };
          }
          case "hay_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const f = feedPerDay(i.weight_lb, i.pct_of_body_weight, rules.hay);
            if (!f) return { error: "That weight or percent looks off." };
            return { calculator: "Hay per day", answer: `About ${weight(f.chosen, 1)} of hay a day (usual range ${weight(f.min, 1)} to ${weight(f.max, 1)}).`, working: [`${i.weight_lb} lb x ${i.pct_of_body_weight ?? rules.hay.usual}% = ${num(f.chosen, 1)} lb`, `Split in 2 feedings: ${weight(f.perFeeding2, 1)} each; in 3: ${weight(f.perFeeding3, 1)} each`], note: CALC_NOTE, open: calcLink("feed") };
          }
          case "water_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const load = i.load ?? "rest";
            const w = waterGallons(i.weight_lb, load, rules.water);
            if (!w) return { error: "That weight looks off." };
            const volume = (gal: number) => formatVolumeL(galToL(gal), units, 0);
            return { calculator: "Water per day", answer: `About ${volume(w.low)} to ${volume(w.high)} a day (${load.replaceAll("_", " ")}).`, working: [`${rules.water[load].low} to ${rules.water[load].high} US gallons per 100 lb of horse (National Research Council, 2007)`], note: CALC_NOTE, open: calcLink("water") };
          }
          case "dewormer_dose": {
            if (i.weight_lb == null || i.tube_treats_lb == null) return missing("the horse's weight and how many pounds one tube treats");
            const d = dewormerDose(i.weight_lb, i.tube_treats_lb, i.tube_step_lb);
            if (!d) return { error: "Those numbers look off." };
            return { calculator: "Dewormer dose", answer: `Dose for ${weight(d.setFor)} (rounded up from ${weight(i.weight_lb)}): ${d.tubes} tube${d.tubes === 1 ? "" : "s"}${d.ringAt ? `, last one set at ${weight(d.ringAt)}` : ""}.`, working: [`Round up to the next mark: ${d.setFor} lb`, `${d.setFor} / ${i.tube_treats_lb} = ${num(d.fraction, 2)} tubes`], note: "The product label always wins; ask your vet about your worming plan.", open: calcLink("dewormer") };
          }
          case "height_convert": {
            // 15.2 is 15 hands 2 inches, read the same way as on the screen; half inches come in as inches or centimetres.
            const fromHands = i.height_hands != null ? parseHands(String(i.height_hands)) : null;
            if (i.height_in == null && i.height_cm == null && i.height_hands != null && fromHands == null) return { error: "In hands, the number after the dot is inches and only goes 0 to 3. Ask the member again, or ask for inches." };
            const inches = i.height_in ?? (i.height_cm != null ? cmToIn(i.height_cm) : fromHands);
            if (inches == null) return missing("a height");
            const h = heightAll(inches);
            if (!h) return { error: "That height looks off." };
            return { calculator: "Height", answer: `${h.hands} hands = ${num(h.inches, 1)} inches = ${Math.round(h.cm * CM_DECIMALS) / CM_DECIMALS} cm. ${h.pony ? "Pony height." : "Horse height."}`, working: ["1 hand = 4 inches; 15.2 means 15 hands and 2 inches"], open: calcLink("height") };
          }
          case "foaling_date": {
            if (!i.bred_on || !isYmdDate(i.bred_on)) return missing("the breeding date as YYYY-MM-DD");
            const f = foalingDates(i.bred_on, i.last_bred_on, rules.foaling);
            if (!f) return { error: "That date does not look right." };
            const today = new Date().toISOString().slice(0, DATE_LENGTH);
            return { calculator: "Foaling date", answer: `Due about ${f.due}. Common window ${f.early} to ${f.late}.`, working: [`Bred ${i.bred_on}; about ${rules.foaling.due} days on average, ${rules.foaling.early} to ${rules.foaling.late} is common`, `${f.daysFrom(today)} days since breeding as of ${today}`], note: "Mares vary a lot. Ask your vet to confirm with a pregnancy check.", open: calcLink("foaling") };
          }
          case "strides": {
            if (i.distance_ft == null) return missing("the distance in feet");
            const size = i.size ?? "horse";
            const s = strideCount(i.distance_ft, size, rules.strides, length);
            if (!s) return { error: "That distance does not look right (try 1 to 400 feet)." };
            return { calculator: "Strides", answer: `${length(i.distance_ft)}: ${s.words} (about ${s.strides} stride${s.strides === 1 ? "" : "s"}, ideal ${length(s.idealFt)}).`, working: [`Stride for a ${size.replace("_", " ")}: ${length(rules.strides.ft[size])}, plus ${length(rules.strides.landTakeoffFt)} for landing and take-off`, `Ideal distances: ${s.table.slice(0, TABLE_SHOWN).map((t) => `${t.strides} = ${length(t.ft)}`).join(", ")}`], open: { label: "Open stride calculator", href: "/tools/strides" } };
          }
          case "arena_footing": {
            if (i.length_ft == null || i.width_ft == null || i.depth_in == null) return missing("arena length and width in feet and depth in inches");
            const sand = rules.sandLbFt3;
            const us = footingUS(i.length_ft, i.width_ft, i.depth_in, tonsPerYd3(sand));
            const m = footingMetric(ftToM(i.length_ft), ftToM(i.width_ft), inToCm(i.depth_in), tonnesPerM3(sand));
            if (!us || !m) return { error: "Those measurements look off." };
            const size = `${i.length_ft} x ${i.width_ft} ft x ${i.depth_in} in`;
            return metric
              ? { calculator: "Arena footing", answer: `About ${num(m.m3, 1)} cubic metres, roughly ${num(m.tonnes, 1)} tonnes.`, working: [`${size} = ${num(m.m3, 1)} cubic metres`, `At ${tonnesPerM3(sand)} tonnes per cubic metre (changes with material and wetness)`], open: calcLink("footing") }
              : { calculator: "Arena footing", answer: `About ${num(us.yd3, 1)} cubic yards, roughly ${num(us.tons, 1)} tons.`, working: [`${size} = ${num(us.ft3)} cubic ft = ${num(us.yd3, 1)} cubic yd`, `At ${tonsPerYd3(sand)} tons per cubic yard (changes with material and wetness)`], open: calcLink("footing") };
          }
        }
  return missing("which calculator to use");
}
