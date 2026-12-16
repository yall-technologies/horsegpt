// Standard speed-event patterns drawn in the app (geometry is public; measurements cited from the rulebooks below).
// Associations and shows may shorten a pattern to fit the arena: the rulebook of the show you enter always wins.
import { CHECKED, type Link } from "./associations";

export type PatternKey = "barrels" | "poles" | "keyhole" | "stake" | "goat";

export type Pattern = {
  key: PatternKey;
  name: string;
  event: string;
  measurements: string[];
  steps: string[];
  sources: Link[];
  note?: string;
};

const src = (label: string, url: string): Link => ({ label, url, checked: CHECKED });
const NM4H = src("New Mexico 4-H Rodeo Rule Book 2026 (PDF)", "https://nm4h.nmsu.edu/documents/2026-NM-4-H-Rodeo-Rule-Book-2-24-26.pdf");
const NBHA = src("NBHA 2026 Rulebook, Section A rule 4 (PDF)", "https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf");

export const PATTERNS: Pattern[] = [
  {
    key: "barrels", name: "Cloverleaf barrel pattern", event: "Barrel racing",
    measurements: [
      "Start line to barrels 1 and 2: 60 feet (20 yards)",
      "Barrel 1 to barrel 2: 90 feet",
      "Barrels 1 and 2 to barrel 3: 105 feet each",
      "NBHA minimums: barrels 1 and 2 at least 15 feet off the side fence, at least 30 feet from barrel 3 to the back fence, at least 30 feet from the timeline to barrel 1",
    ],
    steps: [
      "Cross the start line at speed, heading for the inside (left side) of barrel 1, the barrel on your right.",
      "Turn barrel 1 to the right, a full circle around it.",
      "Ride across to barrel 2 and turn it to the left.",
      "Ride up to barrel 3 and turn it to the left.",
      "Run home straight down the middle and cross the finish line.",
    ],
    note: "This shows a right-barrel-first run. You may start on the left barrel instead; then every turn is the other way.",
    sources: [NM4H, NBHA],
  },
  {
    key: "poles", name: "Pole bending", event: "Pole bending",
    measurements: ["6 poles in a straight line", "21 feet between poles", "First pole 21 feet from the start line"],
    steps: [
      "Run straight down one side of the poles to the far pole.",
      "Turn around the far pole.",
      "Weave back through all the poles toward the start.",
      "Turn around the first pole.",
      "Weave through the poles again to the far end.",
      "Turn the far pole and run straight home past the poles across the finish line.",
    ],
    sources: [NM4H, src("AQHA: Pole bending", "https://www.aqha.com/it/pole-bending")],
  },
  {
    key: "keyhole", name: "Keyhole race", event: "Keyhole (gymkhana)",
    measurements: ["Start/finish line to the keyhole neck: 75 feet", "Neck: 10 feet long between poles",
      "Neck width: 6 feet junior, 5 feet intermediate, 4 feet senior (5 feet if one width is used)", "At least 30 feet behind the neck to the back fence"],
    steps: ["Cross the start line and run straight into the keyhole neck.", "Turn around inside the keyhole, either direction, without stepping on the lines.",
      "Run back out through the same neck.", "Run home across the finish line."],
    sources: [src("NDSU Extension: Keyhole pattern (PDF)", "https://www.ndsu.edu/agriculture/sites/default/files/2021-07/Keyhole.pdf")],
  },
  {
    key: "stake", name: "Stake race", event: "Stake race (gymkhana)",
    measurements: ["Two poles 100 feet apart", "Pole A 20 feet from the start/finish line", "Pole B 120 feet from the start/finish line"],
    steps: ["Cross the start line and ride down one side of the course to pole B.", "Turn pole B.", "Ride to pole A and turn it the opposite way.",
      "Ride back to pole B and turn it opposite to pole A, finishing the figure eight.", "Run home across the finish line."],
    sources: [src("WSU Extension: Idaho stake race pattern (PDF)", "https://wpcdn.web.wsu.edu/extension/uploads/sites/74/2014/02/Horse-Patterns-Idaho-Stake-Race1.pdf")],
  },
  {
    key: "goat", name: "Goat tying layout", event: "Goat tying",
    measurements: ["Start line 100 feet from the stake", "Goat tied to the stake with a 10-foot cotton rope"],
    steps: ["Ride from behind the start line to the goat.", "Get off, catch the goat and put it on the ground.", "Tie any three legs with at least one wrap and finish with a half hitch.",
      "Throw both hands up and step back.", "The tie must hold for six seconds."],
    note: "Some 4-H and youth programs set no fixed distance to the goat. Check your rulebook.",
    sources: [NM4H, src("Nebraska 4-H horse show guide: Goat tying", "https://4h.unl.edu/nebraska-4-h-horse-show-judging-guide/cattle-classes-level-2-3/goat-tying")],
  },
];

export const patternByKey = (k: string) => PATTERNS.find((p) => p.key === k) ?? null;
