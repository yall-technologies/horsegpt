import type { FormSpec } from "../spec";

export const HORSE_FORMS = {
  horseCard: {
    table: "barn_horse_cards", one: "barn_id,animal_id", title: "Care sheet", save: "Save", saved: "Care sheet saved.",
    fields: [
      { key: "board_note", label: "Note for the whiteboard", kind: "text", max: 300, ex: "Stall rest until Friday" },
      { key: "turnout_gear", label: "What it wears outside", kind: "text", max: 300, ex: "Fly mask, bell boots" },
      { key: "handling", label: "How to handle it", kind: "long", max: 1000, ex: "Leads from both sides. Don't tie to a trailer." },
    ],
  },
  horseJob: {
    table: "barn_horse_jobs", title: "Put somebody down for a job", change: "Change the job", saved: "Job saved.", gone: "Job removed.",
    fields: [
      { key: "duty_key", label: "Job", kind: "choice", from: "duties", half: true },
      { key: "user_id", label: "Who", kind: "choice", from: "people", none: "Whoever is on", half: true },
      { key: "days", label: "Days", kind: "days" },
      { key: "at_time", label: "Time", kind: "time", half: true },
      { key: "minutes", label: "About how many minutes", kind: "whole", min: 1, half: true },
      { key: "note", label: "Note", kind: "text", max: 500 },
    ],
  },
  horsesMove: {
    fn: "barn_horses_move", title: "Move horses to another ranch", save: "Move them", saved: "Moved. Their history stays with them.",
    fields: [
      { key: "to", label: "Which ranch", kind: "choice", from: "barns", required: true },
      { key: "animals", label: "Which horses", kind: "many", from: "horses", required: true },
    ],
  },
} as const satisfies Record<string, FormSpec>;
