// The plain-English subjects the AI may name when the word lists find none, and which records each one needs.
import type { MyRecords } from "../records.ts";
import type { Net } from "./net.ts";
import type { Subject, Topic } from "./words.ts";

/** `words` only sort the list, so the likeliest stands first. */
export type Theme = { id: string; text: string; net?: Net; parts?: Theme[] };
const care = (id: string, text: string, ...topics: Topic[]): Theme => ({ id, text, net: { subjects: ["care"], topics } });
const plain = (id: string, text: string, ...subjects: Subject[]): Theme => ({ id, text, net: { subjects } });

/** Two short steps, so no list is long. */
export const THEMES: Theme[] = [
  { id: "care", text: "A horse's care: shots, papers, worming, feet, teeth, feed, medicine or the vet", parts: [
    care("shots", "Shots or vaccines", "vaccine"),
    care("papers", "Coggins tests or health papers", "coggins", "certificate"),
    care("worming", "Worming or egg counts", "worm", "fecal"),
    care("feet", "Feet, shoes, trims or the farrier", "farrier"),
    care("teeth", "Teeth, floating or the dentist", "dental"),
    care("medicine", "Medicine or treatment a horse is on or was given", "medication", "therapy"),
    care("vet", "A vet visit, an injury or what the vet said", "vet"),
    care("feed", "Feed, hay or supplements a horse gets", "feed"),
  ] },
  plain("calendar", "The calendar: what is due, late, planned or coming up", "calendar"),
  plain("money", "Money I spent, bills or what something cost me", "money"),
  { id: "riding", text: "My rides, runs, lessons, practice or goals", parts: [
    plain("rides", "Rides, runs, lessons or practice I logged", "rides"), plain("goals", "My goals, met or still open", "goals"),
  ] },
  plain("vitals", "A horse's weight, temperature, pulse or body score", "vitals"),
  plain("details", "A horse's age, breed, color, parents or registered name", "details"),
  plain("horses", "How many horses I have, or which ones", "horses"),
  plain("stock", "My cattle or other stock: how many, or how much they were used", "stock"),
];

const PARTS: Record<Subject, (keyof MyRecords)[]> = {
  care: ["care", "calendar"], calendar: ["calendar"], money: ["expenses"], rides: ["rides"], goals: ["goals"], horses: [],
  vitals: ["vitals", "care"], details: ["parents"], stock: ["stock", "stockUse"],
};
/** The record parts a loader must read for these subjects. The horse list is always read. */
export const partsFor = (subjects: readonly Subject[]): (keyof MyRecords)[] => [...new Set(["horses" as const, ...subjects.flatMap((s) => PARTS[s])])];
