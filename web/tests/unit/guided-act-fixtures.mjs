// A made-up barn and pretend AIs for the action tests. A pretend AI proves the code only.
import { act } from "../../src/features/chat-ai/domain/guided/actions/index.ts";
import { SPECS } from "../../src/features/chat-ai/domain/guided/actions/specs/index.ts";
import { questionWords as QUESTION_WORDS } from "../../scripts/guided-ai-test/words.mjs";

export const TODAY = "2026-12-29"; // a Tuesday
export const HORSES = [
  { id: "h1", name: "Dusty", barnName: null },
  { id: "h2", name: "Sunny Biscuit Bar", barnName: "Biscuit" },
  { id: "h3", name: "Maple", barnName: null },
];
export const RECORDS = {
  calendar: [
    { id: "c1", title: "Farrier", kind: "trim", on: "2027-01-08", horseIds: ["h1"] },
    { id: "c2", title: "Vet visit", kind: "item", on: "2027-01-12", horseIds: ["h2"] },
    { id: "c3", title: "Team roping practice", kind: "item", on: "2027-01-02", horseIds: [] },
  ],
  goals: ["Run a 1D", "Ride 3 times a week"],
  ads: ["Used roping saddle", "Bumper pull stock trailer"],
  tags: ["14", "22"],
  shows: [{ slug: "bluebonnet-winter", name: "Bluebonnet Winter Series", on: "2027-01-16", place: "Smith Arena, Waco, TX", classes: [{ id: "00000000-0000-4000-8000-000000000001", name: "Open 4D" }, { id: "00000000-0000-4000-8000-000000000002", name: "Youth" }] }],
};
export const ALL = new Set(SPECS.map((s) => s.key));

export const deps = (over = {}) => ({
  today: TODAY, allowed: ALL, horses: HORSES,
  load: Object.fromEntries(Object.keys(RECORDS).map((k) => [k, async () => RECORDS[k]])),
  words: { pick: "Pick: {{question}} or {{none}}.", copy: "Copy {{what}} or {{none}}.", none: "NONE" },
  questionWords: QUESTION_WORDS, limits: { most: 8, reply: 20 }, ...over,
});

const lines = (prompt) => [...prompt.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: m[1], text: m[2] }));
/** An AI that reads: it takes the first line that is not "something else". */
export const reader = async (ask) => lines(ask.prompt).find((l) => !l.text.startsWith("Something else"))?.n ?? "NONE";
let seed = 7;
const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
export const BAD = {
  one: async () => "1",
  zero: async () => "0",
  random: async (ask) => { const list = lines(ask.prompt); return list.length ? list[next(list.length)].n : String(next(9)); },
  invents: async () => "Rocket the unicorn",
  none: async (ask) => lines(ask.prompt).find((l) => l.text.startsWith("Something else"))?.n ?? "NONE",
};
export const run = (message, { say = reader, before = [], ...over } = {}) => act(say, message, before, deps(over));
