import type { FormSpec } from "../spec";

export const PEOPLE_FORMS = {
  memberCard: {
    table: "barn_member_cards", one: "barn_id,user_id", title: "Job title and locations", save: "Save", saved: "Saved.",
    fields: [
      { key: "title_key", label: "Job title", kind: "choice", from: "titles", none: "No title" },
      { key: "site_ids", label: "Works at", kind: "many", from: "sites", hint: "Pick none for every location." },
      { key: "notes", label: "Notes", kind: "text", max: 500 },
    ],
  },
  request: {
    fn: "boarder_ask", title: "Ask the barn for something", save: "Send it", saved: "Sent. The barn will answer here.",
    fields: [
      { key: "kind", label: "What you need", kind: "choice", from: "requestKinds", half: true },
      { key: "animal", label: "For which horse", kind: "choice", from: "horses", none: "No one horse", half: true },
      { key: "on", label: "Which day", kind: "date", half: true },
      { key: "details", label: "Tell them more", kind: "long", max: 1000 },
    ],
  },
  requestYes: {
    fn: "boarder_answer", title: "Say yes", save: "Say yes", saved: "Answered. It is on the chores list now.",
    fields: [
      { key: "assignee", label: "Who does it", kind: "choice", from: "people", none: "Whoever is on", half: true },
      { key: "cents", label: "Price", kind: "money", hint: "Leave it empty for no charge.", half: true },
      { key: "answer", label: "Note to them", kind: "text", max: 500 },
    ],
  },
  requestNo: { fn: "boarder_answer", title: "Say no", save: "Say no", saved: "Answered.", fields: [{ key: "answer", label: "Say why", kind: "text", max: 500 }] },
  charge: {
    table: "barn_charges", title: "Add an extra charge", change: "Change the charge", saved: "Charge saved. It waits for the client's next bill.", gone: "Charge removed.",
    fields: [
      { key: "client_user_id", label: "Client", kind: "choice", from: "clients", required: true, half: true },
      { key: "animal_id", label: "Horse", kind: "choice", from: "horses", none: "No one horse", half: true },
      { key: "description", label: "For what", kind: "text", required: true, max: 200 },
      { key: "cents", label: "How much", kind: "money", required: true, half: true },
      { key: "on_date", label: "Day", kind: "date", required: true, half: true },
    ],
  },
  billCharges: {
    fn: "barn_charges_bill", title: "Put the extras on a bill", save: "Make the bill", saved: "The bill is a draft. Check it, then send it.",
    fields: [{ key: "due_days", label: "Due in how many days", kind: "whole", min: 0, max: 90, starts: 15 }],
  },
  booking: {
    fn: "area_book", title: "Book a time", save: "Book it", saved: "Booked.",
    fields: [
      { key: "place", label: "Where", kind: "choice", from: "bookable", required: true },
      { key: "starts", label: "From", kind: "when", required: true, half: true },
      { key: "ends", label: "Until", kind: "when", required: true, half: true },
      { key: "note", label: "Note", kind: "text", max: 200 },
    ],
  },
  staffPin: { fn: "barn_pin_save", title: "Your PIN for the barn tablet", save: "Save PIN", saved: "PIN saved.", not: { other: "Pick a different PIN.", paused: "That's enough tries for now. Wait a few minutes, then try again." }, fields: [{ key: "pin", label: "4 to 8 numbers", kind: "pin", required: true, hint: "Only you know it. It is never shown again." }] },
  screen: {
    fn: "barn_screen_pair", title: "Connect a barn TV", save: "Connect it", saved: "Connected. The board is on the TV now.",
    fields: [{ key: "code", label: "The 6 letters on the TV", kind: "text", required: true, max: 6 }, { key: "name", label: "Name this TV", kind: "text", max: 60, ex: "Feed room" }],
  },
  rules: {
    table: "barn_rules", one: "barn_id", title: "Barn settings", save: "Save", saved: "Barn settings saved.",
    fields: [
      { key: "operation_key", label: "What kind of place it is", kind: "choice", from: "operations", none: "Not set" },
      { key: "fence_on", label: "Ask people to be at the barn to clock in", kind: "check", hint: "Someone who is away can still clock in, but has to say why. Their spot is checked and not kept." },
      { key: "fence_feet", label: "How far away still counts, in feet", kind: "whole", min: 100, max: 26400, half: true },
      { key: "overtime_hours", label: "Warn after this many hours a week", kind: "number", min: 1, max: 168, half: true },
      { key: "break_hours", label: "Remind about a break after this many hours", kind: "number", min: 1, max: 24, half: true },
      { key: "billing_day", label: "Day of the month to bill", kind: "whole", min: 1, max: 28, half: true },
      { key: "mares_apart", label: "Warn when mares and stallions or geldings share a turnout group", kind: "check" },
      { key: "house_rules", label: "House rules", kind: "long", max: 4000, hint: "Everybody at the barn can read these." },
    ],
  },
} as const satisfies Record<string, FormSpec>;
