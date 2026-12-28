// The horse calculators the AI can run: their inputs and the link to each calculator screen.
import { z } from "zod";

const BARE_6 = 6;
const BARE_10 = 10;
const BARE_20 = 20;
export const calcLink = (slug: string) => ({ label: "Open this calculator", href: `/tools/calculators/${slug}` });

export const num = z.number().finite();

export const CALC_NOTE = "Estimates only; a vet or the product label has the final word.";


export const calcSchema = z.object({
  calculator: z.enum(["barrel_payout", "weight_tape", "hay_per_day", "water_per_day", "dewormer_dose", "height_convert", "foaling_date", "strides", "arena_footing"]),
  entries: num.optional(), entry_fee: num.optional(), added_money: num.optional(),
  payback_pct: num.optional().describe("Percent of entry fees paid back. Omit if the member did not say; it defaults to 100."),
  divisions: num.optional().describe("Number of divisions, 1 to 6"),
  division_pcts: z.array(num).max(BARE_6).optional().describe("Each division's share of the purse in percent, e.g. [35,30,20,15] for 1D to 4D. Omit for the show office's usual split."),
  place_pcts: z.array(num).max(BARE_20).optional().describe("Each place's share of a division in percent, e.g. [40,30,20,10]. Omit for 40/30/20/10."),
  girth: num.optional(), length: num.optional(), unit: z.enum(["in", "cm"]).optional().describe("Unit for girth and length. Default in."),
  weight_lb: num.optional(), pct_of_body_weight: num.optional(), load: z.enum(["rest", "hot_or_work", "hard"]).optional(),
  tube_treats_lb: num.optional(), tube_step_lb: num.optional(),
  height_in: num.optional(), height_hands: num.optional().describe("Hands as a decimal like 15.2 (15 hands 2 inches)"), height_cm: num.optional(),
  bred_on: z.string().max(BARE_10).optional().describe("YYYY-MM-DD"), last_bred_on: z.string().max(BARE_10).optional(),
  distance_ft: num.optional(), size: z.enum(["horse", "large_pony", "medium_pony", "small_pony"]).optional(),
  length_ft: num.optional(), width_ft: num.optional(), depth_in: num.optional(),
});

export type CalcIn = z.infer<typeof calcSchema>;
