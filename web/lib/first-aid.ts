// Our own first-aid guide for horse owners, written in our words. It covers the first minutes while you wait for your
// vet and never replaces one. Each guide has: do now, don't, when to call the vet (red flags), what to tell the vet, and
// sources. The page for each guide says what we actually opened (SourceCheck) so nobody thinks a guide was checked when
// it was not. Pure data, so the screens and the tests share it.

import type { FirstAidTopic } from "./first-aid-types.ts";
import { TOPICS_A } from "./first-aid-topics-a.ts";
import { TOPICS_B } from "./first-aid-topics-b.ts";

export type { Source, FirstAidTopic } from "./first-aid-types.ts";

export const FIRST_AID_NOTE = "This is a guide for the first few minutes while help is on the way. It does not replace your vet. If you are unsure, call.";
export const FIRST_AID_SOURCES_NOTE = "Every guide lists the sources we used. Where we could only confirm the basics, the guide says so.";

export const FIRST_AID: FirstAidTopic[] = [...TOPICS_A, ...TOPICS_B];

export const topicBySlug = (slug: string) => FIRST_AID.find((t) => t.slug === slug) ?? null;

// ---------------------------------------------------------------- first-aid kit
export type KitItem = { id: string; name: string; why: string; stockName: string };
/** Kit contents from the University of Minnesota and University of Florida pages. stockName is the name to look for on the Stock page. */
export const KIT: KitItem[] = [
  { id: "thermo", name: "Digital thermometer, with a string and clip", why: "A resting temperature is the first number your vet asks for.", stockName: "Thermometer" },
  { id: "steth", name: "Stethoscope", why: "To count the pulse and listen to the gut.", stockName: "Stethoscope" },
  { id: "light", name: "Flashlight with spare batteries", why: "For eyes, wounds and night calls.", stockName: "Flashlight" },
  { id: "gloves", name: "Disposable gloves", why: "For cleaning and checking wounds.", stockName: "Exam gloves" },
  { id: "saline", name: "Sterile saline", why: "Flushes wounds and eyes.", stockName: "Sterile saline" },
  { id: "syringe", name: "Large clean syringe (20 cc or bigger), no needle", why: "To flush a wound.", stockName: "Syringe 20cc" },
  { id: "betadine", name: "Betadine (povidone-iodine), diluted to weak tea", why: "To clean around a wound. Not near the eyes.", stockName: "Betadine" },
  { id: "pads", name: "Non-stick pads and gauze", why: "Cover wounds and press on bleeding.", stockName: "Telfa pads" },
  { id: "roll", name: "Cotton roll or sheet cotton", why: "Pad under a bandage.", stockName: "Roll cotton" },
  { id: "vetwrap", name: "Self-sticking wrap (Vetrap) and elastic tape", why: "Holds the bandage on.", stockName: "Vetrap" },
  { id: "diapers", name: "Baby diapers or other thick pads", why: "Soak up blood and give a thick pressure pad.", stockName: "Diapers" },
  { id: "duct", name: "Duct tape", why: "Holds a foot wrap and a splint.", stockName: "Duct tape" },
  { id: "hemostat", name: "Hemostats and pliers", why: "Pull a splinter, or a nail only if your vet says so.", stockName: "Hemostats" },
  { id: "scissors", name: "Blunt-tipped scissors", why: "Cut bandage, clip hair.", stockName: "Scissors" },
  { id: "pvc", name: "Splint: 6-inch PVC pipe split lengthwise", why: "Support a broken leg before moving.", stockName: "PVC splint" },
  { id: "eye", name: "Eye wash or sterile eye saline", why: "Flush the eye while you wait for the vet.", stockName: "Eye wash" },
  { id: "hose", name: "Cut piece of garden hose", why: "A short piece to keep a nostril open if the face swells.", stockName: "Hose piece" },
  { id: "twitch", name: "Twitch or a rope halter", why: "Safe restraint with a vet's approval.", stockName: "Twitch" },
  { id: "bowl", name: "Unbreakable bowl", why: "Soak a foot or hold saline.", stockName: "Bucket small" },
  { id: "map", name: "Vet number, after-hours number and the route to the nearest equine hospital", why: "Write it on the emergency card.", stockName: "Emergency card" },
];
export const KIT_NOTE = "Your vet may add medicine such as pain relief to the kit. Ask what to keep and how to use it. Never give it before you have talked to your vet.";

/** How many kit items are ticked and which are missing. */
export function kitStatus(have: Iterable<string>): { have: number; total: number; missing: KitItem[] } {
  const h = new Set(have);
  const missing = KIT.filter((k) => !h.has(k.id));
  return { have: KIT.length - missing.length, total: KIT.length, missing };
}
