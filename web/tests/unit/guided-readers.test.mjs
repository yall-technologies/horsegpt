// Numbers, horses and what is left over. Every reader says where it read.
import test from "node:test";
import assert from "node:assert/strict";
import { datesIn, horsesIn, leftOver, numbersIn, rank, timesIn } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";

const nums = (text, skip) => numbersIn(text, skip).map((n) => `${n.value}${n.unit ? ` ${n.unit}` : ""}`).join(", ");

test("numbers and their units", () => {
  const rows = [
    ["$1,200.50", "1200.5 money"], ["85 dollars", "85 money"], ["40 bucks", "40 money"], ["a hundred and fifty dollars", "150 money"], ["45 min", "45 minutes"],
    ["an hour and a half", "90 minutes"], ["half an hour", "30 minutes"], ["a half hour", "30 minutes"], ["2 and a half hours", "150 minutes"], ["two hours and a half", "150 minutes"], ["1 1/2 hours", "90 minutes"], ["1½ hours", "90 minutes"],
    ["rode for an hour", "60 minutes"], ["1,050 lbs", "1050 pounds"], ["101.2 degrees", "101.2 degrees"], ["101.2°F", "101.2 degrees"], ["6 weeks", "6 weeks"], ["6-week", "6 weeks"], ["45min", "45 minutes"],
    ["3 runs", "3 runs"], ["15.2 hands", "15.2 hands"], ["6 years old", "72 months"], ["twenty-four dollars", "24 money"], ["fifteen hundred dollars", "1500 money"],
    ["a thousand two hundred", "1200"], ["a dozen", "12"], ["$1.5k", "1500 money"], ["50 cents", "0.5 money"], ["$.50", "0.5 money"], ["a dollar", "1 money"], ["-5 degrees", "-5 degrees"],
    ["20-30 minutes", "20 minutes, 30 minutes"], ["3 or 4 days", "3 days, 4 days"], ["5 ml", "5"], ["$40 a week", "40 money"], ["twice a day", ""], ["Penny cost a penny", ""], ["one of them", ""], ["this one", ""], ["the second one", ""],
    ["the 5th", ""], ["at 3pm", ""], ["twelve fifty", ""], ["a few hundred dollars", ""], ["B12 shot", ""], ["an apple a day", ""], ["a buck", ""],
  ];
  for (const [text, want] of rows) assert.equal(nums(text), want, text);
});

test("digits inside dates and times are left out when their places are passed in", () => {
  const text = "Nov 3 at 4:30pm, 2026-11-03, paid $85 for 11/3";
  const skip = [...datesIn(text, "2026-12-29", "past"), ...timesIn(text)];
  assert.equal(nums(text, skip), "85 money");
  const [money] = numbersIn(text, skip);
  assert.equal(money.raw, "$85");
  assert.equal(text.slice(money.from, money.to), "$85");
});

const h = (id, name, barnName = null) => ({ id, name, barnName });
const HORSES = [h("d", "Dusty Rose Bar", "Dusty"), h("l", "Smart Little Lena Two", "Lucy"), h("p", "Copper Penny", "Penny"), h("m", "Maple Moon", "May"), h("z", "Zephyr Gold Bar"), h("j", "Jose Bay", "José")];
const who = (text, horses = HORSES, common = ["gold", "bar", "shot"]) => {
  const got = horsesIn(text, horses, common);
  return [...got.found.map((f) => f.horse.id), ...got.unclear.map((u) => `?${u.horses.map((x) => x.id).join("")}`)].join(" ");
};

test("horses by barn name, registered name and a telling part", () => {
  const rows = [
    ["shots for Dusty", "d"], ["DUSTY's shoes", "d"], ["Dustys shoes", "d"], ["Dusty’s shoes", "d"], ["Dusty Rose Bar got shod", "d"], ["Dusty Rose got shod", "d"],
    ["Little Lena is sore", "l"], ["Lena is sore", "l"], ["Zephyr ate", "z"], ["the gold bar", ""], ["Copper ran", "p"], ["Jose is fine", "j"], ["josé", "j"],
    ["Penny had a penny", "p"], ["it cost a penny", ""], ["paid for Penny", "p"], ["penny ate", "?p"], ["may I add a note", ""], ["he may need shoes", ""], ["shoes for May", "m"], ["May's shoes", "m"], ["May got shod", "?m"], ["Maple got shod", "m"],
    ["Dustyrose", ""], ["Dusty-Jo", ""], ["sawdusty", ""], ["5 pennys", ""], ["Lucy and Dusty", "l d"], ["Dusty and Dusty", "d d"],
  ];
  for (const [text, want] of rows) assert.equal(who(text), want, text);
});

test("a name two horses share is unclear", () => {
  const two = [h("a", "Blue Sky Jet", "Jet"), h("b", "Night Jet", "Jet")];
  assert.equal(who("Jet is lame", two), "?ab");
  assert.equal(horsesIn("Jet is lame", two).unclear[0].said, "Jet");
  assert.equal(who("Night Jet is lame", two), "b");
  assert.equal(who("Star and stars", [h("s", "Star")]), "s s");
});

test("what nothing used", () => {
  const text = "Please log $85 for Dusty, he kicked the farrier";
  const used = [...numbersIn(text), ...horsesIn(text, HORSES).found];
  assert.deepEqual(leftOver(text, used, ["please", "log", "for"]), { words: ["he", "kicked", "the", "farrier"], numbers: [], text: "he kicked the farrier" });
  assert.deepEqual(leftOver("shod 2 of them, one of them twice", [], ["of", "them"]).numbers, ["2", "twice"]);
  assert.deepEqual(leftOver("do not log it", [], ["do", "not", "log", "it"]), { words: ["not"], numbers: [], text: "not" });
  assert.equal(leftOver("paid $40 extra", [], ["paid", "extra"]).text, "$40");
  assert.deepEqual(leftOver("", [], []), { words: [], numbers: [], text: "" });
});

test("ranking by words", () => {
  const items = [{ id: "worm", words: ["worm", "wormed", "worming"] }, { id: "shot", words: ["shot"] }, { id: "next", words: ["next shot"] }, { id: "coat", words: ["color"] }];
  assert.deepEqual(rank("When are Dusty's next shots due?", items).map((r) => r.id), ["next", "shot"]);
  assert.deepEqual(rank("last wormed", items), [{ id: "worm", score: 1 }]);
  assert.deepEqual(rank("snapshot of the discoloration", items), []);
});
