import { z } from "zod";
import type { ReviewKind } from "./kinds";

// What the model must fill for each kind of look (structured output). Kept simple (strings, numbers,
// arrays, short enums) so every model in the switcher can fill them. Frame numbers are 1-based, matching
// the "Picture 1, Picture 2..." labels sent with the images.

const Sure = z.enum(["very likely", "likely", "possible", "unlikely"]);
export type Sure = z.infer<typeof Sure>;
const FrameNote = z.object({ frame: z.number().int().describe("Picture number, starting at 1"), note: z.string() });

export const RideSchema = z.object({
  summary: z.string().describe("Two or three plain sentences about the ride"),
  went_well: z.array(z.string()).describe("What went well, 2 to 4 items"),
  work_on: z.array(z.object({ title: z.string(), why: z.string(), try_this: z.string().describe("One drill or exercise to try") }))
    .describe("Exactly 3 things to work on, most important first"),
  rider_position: z.array(z.string()).describe("Notes on the rider's position: eyes, hands, seat, legs, balance"),
  horse_notes: z.array(z.string()).describe("Notes on the horse: balance, frame, rhythm, willingness, footfalls"),
  frames: z.array(FrameNote).describe("One short observation per picture that shows something worth noting"),
  retake_tips: z.array(z.string()).describe("How to film it better next time, if the pictures were hard to read; else empty"),
});

export const GaitSchema = z.object({
  summary: z.string().describe("Plain observations only. Never a diagnosis. Never say the horse is sound."),
  symmetry: z.string().describe("What the pictures show about left-right symmetry of movement"),
  head_nod: z.string().describe("Any head nod visible across the trot frames, and on which footfall"),
  hip_hike: z.string().describe("Any hip hike or pelvic drop visible across the frames"),
  frames: z.array(FrameNote),
  call_vet_if: z.array(z.string()).describe("Signs that mean call the vet now"),
  tell_your_vet: z.string().describe("A short summary the owner can read to their vet"),
  retake_tips: z.array(z.string()),
});

export const HoofSchema = z.object({
  summary: z.string(),
  views: z.array(z.object({ view: z.string(), notes: z.array(z.string()) })).describe("Notes per photo"),
  balance: z.string().describe("Medial-lateral and front-back balance as far as visible"),
  angles: z.string().describe("Hoof-pastern axis and heel angle as far as visible"),
  flares_and_cracks: z.array(z.string()),
  ask_your_farrier: z.array(z.string()),
  retake_tips: z.array(z.string()),
});

export const SaddleSchema = z.object({
  summary: z.string(),
  bridging: z.string().describe("Does the tree contact the back evenly, or touch only at front and back"),
  wither_clearance: z.string(),
  level_seat: z.string().describe("Is the lowest point of the seat in the middle"),
  other: z.array(z.string()),
  ask_your_fitter: z.array(z.string()),
  retake_tips: z.array(z.string()),
});

export const ConformationSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  watch_points: z.array(z.string()),
  by_area: z.array(z.object({ area: z.string(), note: z.string() })).describe("Head and neck, shoulder, back, hip, legs, feet"),
  caveat: z.string(),
  retake_tips: z.array(z.string()),
});

export const BodyConditionSchema = z.object({
  score: z.number().describe("Henneke body condition score estimate, 1 to 9, halves allowed"),
  sure: Sure,
  by_area: z.array(z.object({ area: z.string(), note: z.string() }))
    .describe("The six Henneke areas: neck, withers, loin, tailhead, ribs, behind the shoulder"),
  reasoning: z.string(),
  next_steps: z.array(z.string()),
  caveat: z.string(),
  retake_tips: z.array(z.string()),
});

export const BreedSchema = z.object({
  breeds: z.array(z.object({ name: z.string(), sure: Sure, why: z.string() })).describe("1 to 3 likely breeds or types"),
  color: z.object({ name: z.string(), sure: Sure, why: z.string() }),
  markings: z.string(),
  caveat: z.string(),
  retake_tips: z.array(z.string()),
});

export const MarkingsSchema = z.object({
  color: z.string(),
  face: z.array(z.string()).describe("Face markings: star, stripe, blaze, snip, bald face..."),
  legs: z.array(z.object({ leg: z.string(), marking: z.string() })),
  other: z.array(z.string()).describe("Brands, scars, whorls, spots"),
  matches: z.array(z.object({ horse_number: z.number().int(), sure: Sure, why: z.string() }))
    .describe("Which of the member's horses (by number in the list) this could be. Empty if none fit."),
  caveat: z.string(),
  retake_tips: z.array(z.string()),
});

export const SCHEMAS = {
  ride: RideSchema, gait: GaitSchema, hoof: HoofSchema, saddle: SaddleSchema, conformation: ConformationSchema,
  body_condition: BodyConditionSchema, breed: BreedSchema, markings: MarkingsSchema,
} satisfies Record<ReviewKind, z.ZodTypeAny>;

export type RideResult = z.infer<typeof RideSchema>;
export type GaitResult = z.infer<typeof GaitSchema>;
export type HoofResult = z.infer<typeof HoofSchema>;
export type SaddleResult = z.infer<typeof SaddleSchema>;
export type ConformationResult = z.infer<typeof ConformationSchema>;
export type BodyConditionResult = z.infer<typeof BodyConditionSchema>;
export type BreedResult = z.infer<typeof BreedSchema>;
export type MarkingsResult = z.infer<typeof MarkingsSchema>;

/** What is stored in ai_reviews.result: the model's answer plus where its pictures came from. */
export type StoredFrame = { path: string; atMs: number | null; label: string };
export type StoredResult = {
  answer: Record<string, unknown>;
  frames: StoredFrame[];
  video_path: string | null;
  discipline?: string | null;
  focus?: string[];
  matched?: { number: number; animalId: string; name: string }[]; // markings: who each number was
};
