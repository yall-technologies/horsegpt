import type { FormSpec } from "../spec";

const TEXT = 80;
const NOTE = 500;
const LONG = 1000;

// Locations, what an area holds, and what is marked on the map.
export const PLACE_FORMS = {
  site: {
    table: "barn_sites", title: "Add a location", change: "Change the location", saved: "Location saved.", gone: "Location removed. Its areas stay at the barn.",
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, max: TEXT, ex: "North place" },
      { key: "kind_key", label: "What it is", kind: "choice", from: "siteKinds", half: true },
      { key: "town", label: "Town", kind: "text", max: TEXT, half: true },
      { key: "address", label: "Address", kind: "text", max: 200 },
      { key: "spot", label: "Spot on the map", kind: "spot", hint: "Stand there and tap the button, or type the two numbers. The clock-in circle and the weather use it." },
      { key: "notes", label: "Notes", kind: "long", max: LONG },
    ],
  },
  area: {
    table: "barn_places", title: "Area details", change: "Change the details", saved: "Area saved.",
    fields: [
      { key: "kind_key", label: "What it is", kind: "choice", from: "areaKinds", half: true },
      { key: "also_key", label: "Also used as", kind: "choice", from: "areaKinds", none: "Nothing else", half: true },
      { key: "used_as", label: "Right now it is", kind: "choice", from: "areaKinds", none: "The usual", half: true },
      { key: "site_id", label: "Location", kind: "choice", from: "sites", none: "The barn itself", half: true },
      { key: "acres", label: "Acres", kind: "number", min: 0, half: true },
      { key: "fence_feet", label: "Fence, in feet", kind: "whole", min: 0, half: true },
      { key: "bookable", label: "People can book it", kind: "check", hint: "For an arena, round pen or wash rack." },
    ],
    // The first seven kinds are the database's own list; any other kind is kept beside it.
    prep: (v) => (v.kind_key === undefined ? v : { ...v, kind: BASE_KINDS.has(String(v.kind_key)) ? v.kind_key : "other" }),
  },
  pin: {
    table: "barn_pins", title: "Mark a spot", change: "Change the spot", saved: "Spot saved.", gone: "Spot removed.",
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, max: TEXT, ex: "Main water shut-off" },
      { key: "kind_key", label: "What it is", kind: "choice", from: "pinKinds" },
      { key: "place_id", label: "In which area", kind: "choice", from: "places", none: "Not in an area", half: true },
      { key: "site_id", label: "Location", kind: "choice", from: "sites", none: "The barn itself", half: true },
      { key: "note", label: "How to find it", kind: "long", max: NOTE },
      { key: "spot", label: "Spot on the map", kind: "spot" },
      { key: "photo_paths", label: "Photos", kind: "photos" },
    ],
  },
  code: {
    fn: "barn_code_set", title: "Gate or lock code", save: "Save code", saved: "Code saved. Each look at it is written down.",
    fields: [{ key: "code", label: "Code", kind: "text", max: 60, hint: "Leave it empty to take the code away." }],
  },
  paper: {
    table: "barn_files", title: "Add a blueprint or paper", change: "Change the paper", saved: "Saved.", gone: "Removed.",
    fields: [
      { key: "title", label: "Name", kind: "text", required: true, max: 120 },
      { key: "kind", label: "What it is", kind: "choice", fixed: [{ value: "blueprint", label: "Blueprint" }, { value: "paper", label: "Paper or permit" }, { value: "photo", label: "Photo" }] },
      { key: "place_id", label: "In which area", kind: "choice", from: "places", none: "The whole barn" },
      { key: "path", label: "The file", kind: "file", required: true, hint: "A photo or a PDF." },
    ],
  },
  keepApart: {
    table: "barn_keep_apart", title: "Keep two horses apart", change: "Change this", saved: "Saved. Turnout warns you when both are in one group.", gone: "They can go out together again.",
    fields: [
      { key: "animal_a", label: "First horse", kind: "choice", from: "horses", required: true, half: true },
      { key: "animal_b", label: "Second horse", kind: "choice", from: "horses", required: true, half: true },
      { key: "reason", label: "Why", kind: "text", max: 200 },
    ],
    prep: (v) => (String(v.animal_a) > String(v.animal_b) ? { ...v, animal_a: v.animal_b, animal_b: v.animal_a } : v),
  },
} as const satisfies Record<string, FormSpec>;

export const BASE_KINDS: ReadonlySet<string> = new Set(["stall", "paddock", "pasture", "arena", "round_pen", "wash_rack", "other"]);
