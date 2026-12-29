// One test per kind of message members write, on a second made-up barn. A pretend AI proves the code only.
import test from "node:test";
import assert from "node:assert/strict";
import { BAD, TODAY, run } from "./guided-act-fixtures.mjs";

const HORSES = [
  { id: "a", name: "Silver Creek Remedy", barnName: "Remy", sex: "mare", color: "gray", breed: "Quarter Horse", foalYear: 2014 },
  { id: "b", name: "Double Barrel Jethro", barnName: "Jet", sex: "gelding", color: "black", breed: "Thoroughbred", foalYear: 2010 },
  { id: "c", name: "Cactus Flat Nickel", barnName: "Nickel", sex: "gelding", color: "red roan", breed: "Quarter Horse", foalYear: 2021 },
];
const item = (id, title, kind, on, horseIds = []) => ({ id, title, kind, on, horseIds });
const RECORDS = {
  calendar: [
    item("1", "Shoe Remy", "trim", "2027-01-05", ["a"]), item("2", "Trim due", "trim", "2027-01-05", ["a"]),
    item("3", "Deworm the whole barn", "deworm", "2027-01-08"), item("4", "Deworming due", "deworm", "2027-01-08", ["b"]),
    item("5", "Vet call for Jet", "item", "2027-01-20", ["b"]), item("6", "Nickel teeth", "float", "2026-11-30", ["c"]),
  ],
  goals: ["Jet side passes", "Remy under 18 seconds", "Ride 200 days"],
  ads: ["Show halter, leather", "Stock saddle"],
  tags: ["7", "8", "9"],
};
const load = Object.fromEntries(Object.keys(RECORDS).map((k) => [k, async () => RECORDS[k]]));
const here = (message, over = {}) => run(message, { horses: HORSES, load, ...over });
const one = (key, args) => ({ propose: { key, args } });
const care = (horse, kind, more = {}) => one("log_care", { horse, kind, date: TODAY, ...more });
const spent = (args) => one("add_expense", args);
const used = (tag, runs) => ({ key: "log_stock_use", args: { tag, runs, date: TODAY } });
const NOTHING = { say: "Okay, I haven't saved or changed anything." };

// [the message, exactly what it must make]
const SAVED = [
  // shorthand, barn spelling, typos
  ["trimmed remy this mornin", care("Remy", "trim")],
  ["wormd nickel 2day with strongid", care("Nickel", "deworm", { product: "strongid" })],
  ["gave nickel 10cc of banamine last nite", care("Nickel", "medication", { date: "2026-12-28", product: "banamine", dose: "10cc" })],
  ["remy got her hooves trimmed today", care("Remy", "trim")],
  ["junior floated remy today 140", care("Remy", "float", { given_by: "junior", cost: 140 })],
  ["rode the black gelding 30 min", one("log_ride", { kind: "ride", horse: "Jet", minutes: 30 })],
  ["rode jet an hour on the trail yesterday", one("log_ride", { kind: "trail", horse: "Jet", date: "2026-12-28", minutes: 60 })],
  ["nickels weight 1020", one("log_vitals", { horse: "Nickel", weight_lb: 1020 })],
  ["paid 85 for shavings", spent({ amount: 85, kind: "bedding", notes: "shavings" })],
  ["paid the farrier 90", spent({ amount: 90, kind: "farrier" })],
  ["#7 ran twice today", { propose: used("7", 2) }],
  // several head at once
  ["ran #7 3 times and #9 once today", { propose: [used("7", 3), used("9", 1)] }],
  // a "no" that isn't about the order
  ["Jet side passed both ways with no trouble, mark that goal done", one("mark_goal_met", { goal: "jet side passes" })],
  // corrections and self-corrections
  ["remy isnt gray shes a buckskin, update it", one("update_horse", { horse: "Remy", color: "Buckskin" })],
  ["nickels sire is iron duke, fix that", one("update_horse", { horse: "Nickel", sire: "Iron Duke" })],
  ["remind me friday i mean saturday to order hay", one("add_reminder", { title: "order hay", date: "2027-01-02" })],
  ["log a ride on remy, no sorry on jet, 20 min", one("log_ride", { kind: "ride", horse: "Jet", minutes: 20 })],
  ["don't let me forget to remind me friday to call the vet", one("add_reminder", { title: "call the vet", date: "2027-01-01" })],
  ["remind me to call the vet tmrw about jets cough", one("add_reminder", { title: "call the vet about jets cough", date: "2026-12-30", horse: "Jet" })],
  // the calendar: a horse's own item, a whole-barn item
  ["mark the shoeing for remy done", one("mark_item_done", { item: "shoe remy", horse: "Remy" })],
  ["we all got wormed today, check it off", one("mark_item_done", { item: "deworm the whole barn" })],
  // new horse, stock colors, prices, ads
  ["add a new mare, registered name Blue Valley Sioux, call her Sue, bay roan APHA paint foaled 2018",
    one("add_horse", { name: "Blue Valley Sioux", barn_name: "Sue", breed: "Paint", sex: "mare", color: "Bay Roan", foal_year: 2018 })],
  ["add a steer tag 60 brindle", one("add_stock", { tag: "60", kind: "cattle", sex: "steer", color: "Brindle" })],
  ["save a search for a horse trailer under 8k", one("save_market_search", { kind: "trailer", words: "horse", max_price: 8000 })],
  ["stock saddle sold, mark it", one("set_ad_status", { ad: "stock saddle", status: "sold" })],
  ["sold the halter! mark the ad", one("set_ad_status", { ad: "halter", status: "sold" })],
];

// [the message, a piece of the question it must get]
const ASKED = [
  ["rode my gelding today", "Jet or Nickel"],
  ["log that my gelding got his feet done", "Jet or Nickel"],
  ["move that vet thing to friday", "Nickel teeth"],
  ["mark that goal done", "Which goal"],
  ["Jet didn't side pass at all, mark that goal done", "Which goal"],
  ["remy loaded great today, mark that goal done", "Which goal"],
  ["mark the gelding sold", "I haven't changed any ad"],
  ["ran the calves tonite, put it down", "how many runs each"],
  ["ran #7 3 times, #8 twice and #9", "How many runs for each tag"],
  ["put down 50 for remy and jet", "each of Remy and Jet"],
  ["i rode remy and paid 20 for hay", "one at a time"],
  ["log jets shots, not nickel", "one horse at a time"],
  ["jet almost got his shots today, log it", "settled"],
  ["kay rode jet today", "Do you want me to save that"],
  ["shot clinic was fun with remy", "Do you want me to save that"],
];

// Chat, questions, worries, plans and other people's horses: nothing is saved and nothing is asked about saving.
const LEFT_ALONE = [
  "remy was so fresh today i nearly came off", "farrier is getting pricey", "last time jet got floated", "tell me when remy was wormed",
  "my sisters horse got floated today", "buddy of mine has a mare that got wormed last week", "lady at the barn spent 500 on a saddle",
  "kay's gray mare got floated", "i got my shots today", "i rode my bike 20 min", "wish i had wormed remy yesterday", "i should trim nickel",
  "jet is lame and i gave him bute", "farrier cancelled on remy today", "jet didnt get his shots today", "spent 3 hours cleaning stalls",
  "had to put jet down today",
];

test("each kind of message saves exactly what was said", async () => {
  for (const [message, want] of SAVED) assert.deepEqual(await here(message), want, message);
});

test("what isn't proven is asked", async () => {
  for (const [message, piece] of ASKED) {
    const got = await here(message);
    assert.ok(got !== "not an order" && "ask" in got && got.ask.includes(piece), `${message} -> ${JSON.stringify(got)}`);
  }
});

test("chat is left alone", async () => {
  for (const message of LEFT_ALONE) assert.equal(await here(message), "not an order", message);
});

test("told not to, it says nothing was saved", async () => {
  for (const message of ["dont log that", "do NOT mark remys shoeing done she wasnt here", "don't put that ride on there"]) assert.deepEqual(await here(message), NOTHING, message);
});

test("a bad AI gets nothing wrong through on these either", async () => {
  for (const [name, say] of Object.entries(BAD)) {
    for (let round = 0; round < (name === "random" ? 10 : 1); round++) {
      for (const [message, want] of SAVED) {
        const got = await here(message, { say });
        if (typeof got === "object" && "propose" in got) assert.deepEqual(got, want, `${name}: ${message}`);
      }
      for (const message of [...ASKED.map((a) => a[0]), ...LEFT_ALONE]) {
        const got = await here(message, { say });
        assert.ok(got === "not an order" || "ask" in got, `${name}: ${message} -> ${JSON.stringify(got)}`);
      }
    }
  }
});
