import type { IconName } from "@core/ui/icons";

// Every tool, for the Tools hub. Calculators each have their own page under /tools/calculators/<slug>.
export type ToolCard = { href: string; title: string; body: string; icon: IconName; group: "Calculators" | "Riding and runs" | "Barn and safety" };

export const CALCULATORS: { slug: string; title: string; body: string }[] = [
  { slug: "weight", title: "Weight tape", body: "Estimate body weight by tape, by type of horse, or for a foal." },
  { slug: "feed", title: "Hay per day", body: "How much forage a day, and how much hay to buy." },
  { slug: "body-condition", title: "Body condition score", body: "The 1 to 9 Henneke scale, in plain words." },
  { slug: "water", title: "Water per day", body: "How much a horse should drink, and what changes it." },
  { slug: "dewormer", title: "Dewormer dose", body: "Where to set the ring on the tube, rounding up." },
  { slug: "height", title: "Height: hands, inches, cm", body: "Convert any height at the withers." },
  { slug: "trailer", title: "Trailer and towing check", body: "Horses, trailer, tack and water against your tow rating." },
  { slug: "foaling", title: "Foaling date", body: "Due date from the breeding date, with the usual window." },
  { slug: "footing", title: "Arena footing", body: "Cubic yards or cubic metres, and tons, for a new layer." },
];

export const TOOLS: ToolCard[] = [
  ...CALCULATORS.map((c) => ({ href: `/tools/calculators/${c.slug}`, title: c.title, body: c.body, icon: "settings" as IconName, group: "Calculators" as const })),
  { href: "/tools/payout", title: "Payout calculator", body: "Barrel race purse, divisions and what each place pays.", icon: "ribbon", group: "Calculators" },
  { href: "/tools/timer", title: "Run timer", body: "Stopwatch with barrel or pole splits, to the hundredth.", icon: "clock", group: "Riding and runs" },
  { href: "/tools/runs", title: "Run log and analysis", body: "Personal bests, trends, slow splits and D bands.", icon: "ribbon", group: "Riding and runs" },
  { href: "/tools/strides", title: "Course walk and strides", body: "Strides between fences, ground poles and course time.", icon: "flag", group: "Riding and runs" },
  { href: "/tools/dressage", title: "Dressage practice tests", body: "Learn, hear it read out, and see each movement drawn.", icon: "doc", group: "Riding and runs" },
  { href: "/arena", title: "Arena and course designer", body: "Place barrels, jumps, poles and cones; see distances and strides; save and print.", icon: "areas", group: "Riding and runs" },
  { href: "/tools/emergency", title: "Emergency contacts", body: "Who to call. Used on stall cards.", icon: "alert", group: "Barn and safety" },
  { href: "/tools/stall-card", title: "Stall card", body: "A printable card for the stall door, with a QR code.", icon: "horse", group: "Barn and safety" },
  { href: "/tools/qr", title: "QR codes", body: "For a horse's page, any link or text, or a stall card.", icon: "qr", group: "Barn and safety" },
  { href: "/tools/settings", title: "Units", body: "US or metric for every measurement.", icon: "settings", group: "Barn and safety" },
];
