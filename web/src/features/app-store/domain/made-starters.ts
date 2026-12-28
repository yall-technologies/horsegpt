import type { Block } from "./blocks";
import { BLANK_HEAD, type HeadDraft } from "./made-draft-model.ts";

export type Starter = { id: string; title: string; head: HeadDraft; blocks: readonly Block[] };

const head = (name: string, tagline: string, description: string, category: string, icon: string, tone: HeadDraft["tone"]): HeadDraft =>
  ({ ...BLANK_HEAD, name, tagline, description, category, icon, tone });

export const STARTERS: readonly Starter[] = [
  {
    id: "hay", title: "Hay delivery log",
    head: head("Hay delivery log", "What came in, how much and what it cost", "Write down each load of hay when it comes in, so you know what you have bought and what you paid.", "Barn & Care", "farm", "gold"),
    blocks: [
      { type: "field", key: "date", label: "Date delivered", kind: "date", required: true },
      { type: "field", key: "from", label: "Who it came from", kind: "text" },
      { type: "field", key: "hay", label: "Kind of hay", kind: "text" },
      { type: "field", key: "bales", label: "Number of bales", kind: "number", required: true, unit: "bales" },
      { type: "field", key: "cost", label: "What you paid", kind: "money" },
      { type: "field", key: "notes", label: "Notes", kind: "long_text", hint: "Dusty, damp, extra good, where it is stacked" },
      { type: "total", label: "Bales bought", how: "sum", field: "bales" },
      { type: "total", label: "Spent on hay", how: "sum", field: "cost" },
      { type: "history" },
    ],
  },
  {
    id: "trailer", title: "Trailer check before a haul",
    head: head("Trailer check", "Walk around the trailer before you pull out", "A check of the truck and trailer before a haul. Tick each thing after you have looked at it.", "Tools", "check", "teal"),
    blocks: [
      { type: "field", key: "date", label: "Date", kind: "date", required: true },
      { type: "field", key: "trip", label: "Where you're headed", kind: "text" },
      { type: "checklist", key: "checked", label: "Looked at and good", items: [
        "Hitch locked and pin in", "Safety chains crossed and hooked", "Breakaway cable hooked to the truck", "Plug in and all lights working",
        "Brakes tested", "Tire pressure and tread, spare too", "Wheel nuts tight", "Floor boards solid under the mats", "Doors, dividers and latches shut", "Water, papers and first aid kit on board",
      ] },
      { type: "field", key: "fix", label: "Anything that needs fixing", kind: "long_text" },
      { type: "link", label: "Travel and hauling", to: "/travel" },
      { type: "history" },
    ],
  },
  {
    id: "rides", title: "Ride notes",
    head: head("Ride notes", "How each ride went and what to work on next", "A short note after every ride, so you can look back and see what is getting better.", "Horses", "horse", "cream"),
    blocks: [
      { type: "field", key: "date", label: "Date", kind: "date", required: true },
      { type: "field", key: "horse", label: "Horse", kind: "horse" },
      { type: "field", key: "minutes", label: "How long you rode", kind: "number", unit: "minutes" },
      { type: "field", key: "felt", label: "How it went", kind: "choice", options: ["Great", "Good", "So-so", "Rough"] },
      { type: "field", key: "worked", label: "What you worked on", kind: "long_text" },
      { type: "field", key: "next", label: "Work on next time", kind: "text" },
      { type: "total", label: "Time in the saddle", how: "sum", field: "minutes" },
      { type: "total", label: "Rides written down", how: "count" },
      { type: "history" },
    ],
  },
  {
    id: "tack", title: "Tack loan list",
    head: head("Tack loan list", "Who has your tack and whether it came back", "Note each thing you lend out. Change the entry to Yes when it comes home.", "Barn & Care", "book", "ink"),
    blocks: [
      { type: "field", key: "item", label: "What you lent", kind: "text", required: true },
      { type: "field", key: "who", label: "Who has it", kind: "text", required: true },
      { type: "field", key: "lent", label: "Date lent", kind: "date" },
      { type: "field", key: "due", label: "Due back", kind: "date" },
      { type: "field", key: "back", label: "Has it come back?", kind: "yes_no" },
      { type: "field", key: "notes", label: "Notes", kind: "long_text" },
      { type: "history" },
    ],
  },
];
