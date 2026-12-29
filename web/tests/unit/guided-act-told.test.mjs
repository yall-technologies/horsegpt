// Ways of talking the first word lists missed. Every kind has two wordings that must work and one that must not set it off.
import test from "node:test";
import assert from "node:assert/strict";
import { HORSES, RECORDS, run } from "./guided-act-fixtures.mjs";

const BARN = [...HORSES.map((h, i) => ({ ...h, sex: ["gelding", "mare", "mare"][i], color: ["bay", "sorrel", "black"][i], breed: "Quarter Horse", foalYear: 2012 })),
  { id: "h4", name: "Lucky Penny Lane", barnName: "Penny", sex: "mare", color: "palomino", breed: "Paint", foalYear: 2009 }];
const ROWS = { ...RECORDS, goals: [...RECORDS.goals, "Dusty stands tied quietly"], calendar: [...RECORDS.calendar,
  { id: "c4", title: "Fix the round pen gate", kind: "item", on: "2027-01-03", horseIds: [] }, { id: "c5", title: "Clean the tack room", kind: "item", on: "2026-12-20", horseIds: [] }] };
const load = Object.fromEntries(Object.keys(ROWS).map((k) => [k, async () => ROWS[k]]));
const here = (message) => run(message, { horses: BARN, load });
const today = "2026-12-29", yesterday = "2026-12-28", OPEN = "00000000-0000-4000-8000-000000000001", YOUTH = "00000000-0000-4000-8000-000000000002";
const runs = (...pairs) => pairs.map(([tag, n]) => ({ key: "log_stock_use", args: { tag, runs: n, date: today } }));

// Kind: [[message, action, details], ...]
const WORKS = {
  "wanting a reminder is an order": [["want a reminder about maples coggins feb 3", "add_reminder", { title: "maples coggins", date: "2027-02-03", horse: "Maple" }],
    ["i need a note on the calendar to haul to waco jan 9", "add_calendar_item", { title: "haul to waco", date: "2027-01-09" }]],
  "how a test was done is no finding": [["maple had her coggins pulled and sent off to the lab today", "log_care", { horse: "Maple", kind: "coggins", date: today }],
    ["log dusty's coggins, blood drawn yesterday by dr pine", "log_care", { horse: "Dusty", kind: "coggins", date: yesterday, given_by: "dr pine" }]],
  "a show entry": [["sign me up for the open 4d at the bluebonnet on dusty", "enter_show", { event_slug: "bluebonnet-winter", class_id: OPEN, horse: "Dusty" }],
    ["enter biscuit in youth at bluebonnet winter", "enter_show", { event_slug: "bluebonnet-winter", class_id: YOUTH, horse: "Biscuit" }]],
  "selling is an ad": [["i want to sell my roping saddle for $400 in texas", "post_listing", { kind: "tack", title: "roping saddle", price: 400, state: "TX" }],
    ["advertise my roping saddle for $400 in texas", "post_listing", { kind: "tack", title: "roping saddle", price: 400, state: "TX" }]],
  "a training plan": [["training plan: monday long trot 30 min", "add_training_plan", { title: "Training plan", starts_on: today, weeks: 4, items: [{ day: 1, exercise: "long trot", minutes: 30 }] }],
    ["make Dusty a 6 week plan: tuesday trot 30 min", "add_training_plan", { title: "Dusty training plan", horse: "Dusty", starts_on: today, weeks: 6, items: [{ day: 2, exercise: "trot", minutes: 30 }] }]],
  "a story is the member's own words": [["write dusty's story: He was never the fast one. Maybe that is why we kept him, i mean he tries, not today tho.", "write_horse_story", { horse: "Dusty", about: "He was never the fast one. Maybe that is why we kept him, i mean he tries, not today tho." }],
    ["set maple's bio to say she dont like men, w/ or w/o hats, and no she aint for sale", "write_horse_story", { horse: "Maple", about: "she dont like men, w/ or w/o hats, and no she aint for sale" }]],
  "bump, and a plan that got moved": [["bump dustys farrier to the 11th", "move_calendar_item", { item: "farrier", horse: "Dusty", to_date: "2027-01-11" }],
    ["roping practice got moved to jan 5", "move_calendar_item", { item: "roping practice", to_date: "2027-01-05" }]],
  "put down at a weight": [["put dusty down at 1,040 pounds", "log_vitals", { horse: "Dusty", weight_lb: 1040 }], ["penny is at 985 lbs today", "log_vitals", { horse: "Penny", weight_lb: 985, date: today }]],
  "fix it, not the old value": [["change maples birth year, its 2014 not 13", "update_horse", { horse: "Maple", foal_year: 2014 }], ["fix dustys color hes brown not bay", "update_horse", { horse: "Dusty", color: "Brown" }]],
  "words run into a name": [["trimmedDusty yesterday", "log_care", { horse: "Dusty", kind: "trim", date: yesterday }], ["floatedmaple today", "log_care", { horse: "Maple", kind: "float", date: today }]],
  "told as done": [["the round pen gate is fixed", "mark_item_done", { item: "fix the round pen gate" }], ["tack room got cleaned, finally", "mark_item_done", { item: "clean the tack room" }]],
  "an ad named in passing": [["my roping saddle sold, take care of the listing", "set_ad_status", { ad: "roping saddle", status: "sold" }], ["stock trailer sold yesterday, handle the ad", "set_ad_status", { ad: "stock trailer", status: "sold" }]],
  "a no inside a title": [["new goal: 5 rides with no spooking by march 1", "add_goal", { kind: "custom", title: "5 rides with no spooking", ends_on: "2027-03-01" }], ["remind me friday not to feed grain", "add_reminder", { title: "not to feed grain", date: "2027-01-01" }]],
  "a new horse not on the list": [["we bought a new mare called Sugar, sorrel paint", "add_horse", { name: "Sugar", breed: "Paint", sex: "mare", color: "Sorrel" }],
    ["picked up another new gelding, goes by Hank, foaled 2015, no papers", "add_horse", { name: "Hank", barn_name: "Hank", sex: "gelding", foal_year: 2015 }]],
  "a day without a year": [["put a lesson on the calendar march 9", "add_calendar_item", { title: "lesson", date: "2027-03-09" }], ["move the vet visit to the 20th", "move_calendar_item", { item: "vet", to_date: "2027-01-20" }]],
  "money without a dollar sign": [["wrote a check to Dell for shavings today 60", "add_expense", { amount: 60, kind: "bedding", date: today, vendor: "Dell", notes: "shavings" }], ["bought hay yesterday 240", "add_expense", { amount: 240, kind: "feed", date: yesterday, notes: "hay" }]],
  "every week on a day": [["remind me every week on mondays to clean stalls starting jan 4", "add_reminder", { title: "clean stalls", date: "2027-01-04", repeat: "weekly" }],
    ["put lesson on the calendar every friday starting this friday", "add_calendar_item", { title: "lesson", date: "2027-01-01", repeat: "weekly" }]],
  "a goal reached, told either way round": [["dusty stood tied quietly all day, mark that goal off", "mark_goal_met", { goal: "dusty stands tied quietly" }], ["mark that goal off please, dusty stood tied like a rock", "mark_goal_met", { goal: "dusty stands tied quietly" }]],
  "other words for riding": [["loped maple 20 min today", "log_ride", { kind: "ride", horse: "Maple", date: today, minutes: 20 }], ["trotted dusty around for an hour yesterday", "log_ride", { kind: "ride", horse: "Dusty", date: yesterday, minutes: 60 }]],
};

test("each kind saves exactly what was said, in more than one wording", async () => {
  for (const [kind, rows] of Object.entries(WORKS)) for (const [message, key, args] of rows) assert.deepEqual(await here(message), { propose: { key, args } }, `${kind}: ${message}`);
});

test("cattle by bare tag number, each with its count", async () => {
  assert.deepEqual(await here("ran steers today, 14 four, 22 once"), { propose: runs(["14", 4], ["22", 1]) });
  assert.deepEqual(await here("worked the cattle today. 14 went twice and 22 three times"), { propose: runs(["14", 2], ["22", 3]) });
  assert.match((await here("ran steers today, 14 four, 99 once")).ask, /99/);
});

const LEFT = ["i dont need a reminder for that", "the horses bumped the gate tonight", "dusty got pushed into the fence today", "add 50 lbs of grain to the feed room", "Mapleworm is a funny word",
  "the round pen gate isnt fixed yet", "the trailer is loaded", "got the fence fixed", "i sold a saddle once and took care of the shipping", "i sold my saddle last year", "what is a good training plan",
  "we got a new truck called Big Red", "got a new horse trailer today", "my neighbor trimmed theirs today", "my cousin floated hers", "penny is worth a lot", "the round pen gate got painted", "the jackpot was moved to a new arena", "sign me up for the newsletter", "dusty galloped off this morning", "maple trotted over to say hi"];

test("words that only look alike set nothing off", async () => {
  for (const message of LEFT) assert.equal(await here(message), "not an order", message);
  assert.deepEqual(await here("dont change maple's story: she hates it"), { say: "Okay, I haven't saved or changed anything." });
});

test("still a question when it isn't proven", async () => {
  for (const [message, piece] of [["new goal, not today", "not"], ["remind me friday, not saturday, to feed", "not"], ["Maple is gone, report her missing", "last seen"], ["report penny missing", "last seen"],
    ["remind me every friday to feed starting jan 5", "first day"], ["paid for 3 lessons", "save that"], ["bought hay in 2015", "What day"], ["could use a reminder to order shavings", "What day"], ["mark that goal off", "Which goal"], ["put 150 down for the mare", "Which horse"], ["put 80 down on dusty", "What was it for"]]) {
    const got = await here(message);
    assert.ok(got.ask?.includes(piece), `${message} -> ${JSON.stringify(got)}`);
  }
});

test("a question inside a statement is never offered to be saved", async () => {
  for (const m of ["my cousin was bragging on the vet bill and it got me wondering what i paid the vet since june", "best wormer 4 a weanling", "we wormed Dusty and i can't remember when he was done before",
    "Biscuit got her shots with the others, curious whether maple was in on it"]) assert.equal(await here(m), "not an order", m);
  // Told, with nothing asked: still offered or saved.
  assert.notEqual(await here("Dusty got wormed today with Ivermectin"), "not an order");
});
