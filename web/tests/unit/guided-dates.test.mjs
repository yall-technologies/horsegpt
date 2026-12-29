// Days, stretches of time and clock times. A wrong day is a failure; "not sure" or nothing is fine.
import test from "node:test";
import assert from "node:assert/strict";
import { badDates, datesIn, periodsIn, timesIn, unreadDates } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";

// Dec 29 2026 is a Tuesday. Jan 2 2027 is a Saturday, Jan 3 2027 a Sunday.
const TUE = "2026-12-29", WED = "2026-12-30", THU = "2026-12-31", SAT = "2027-01-02", SUN = "2027-01-03";
const days = (text, today, lean = "past") => datesIn(text, today, lean).map((d) => `${d.day}${d.sure ? "" : "?"}`).join(" ");
const table = (name, rows) => test(name, () => {
  for (const [text, want, today = TUE, lean = "past"] of rows) assert.equal(days(text, today, lean), want, `${text} | ${today} ${lean}`);
});

table("plain words", [
  ["Shod Dusty today", TUE], ["yesterday", "2026-12-28"], ["tomorrow", "2026-12-30"], ["this morning", TUE], ["tonight", TUE],
  ["last night", "2026-12-28"], ["the day before yesterday", "2026-12-27"], ["the day after tomorrow", "2026-12-31"],
  ["yesterday's ride", "2026-12-28"], ["tomorrow", "2027-01-01", THU], ["yesterday", "2028-02-29", "2028-03-01"], ["yesterday", "2026-12-31", "2027-01-01"],
]);

table("weekdays", [
  ["last Tuesday", "2026-12-22?"], ["last Tuesday", "2026-12-29", WED], ["last Wednesday", "2026-12-23"], ["last Saturday", "2026-12-26"],
  ["last Sunday", "2026-12-27", SAT], ["last Saturday", "2026-12-26?", SAT], ["last Saturday", "2027-01-02", SUN],
  ["Tuesday", "2026-12-29?"], ["Monday", "2026-12-28"], ["on Friday", "2026-12-25"], ["Friday", "2027-01-01", TUE, "future"], ["Tuesday", "2026-12-29?", TUE, "future"],
  ["this Monday", "2026-12-28"], ["this Friday", "2027-01-01?"], ["this Friday", "2027-01-01", TUE, "future"], ["this Monday", "2026-12-28?", TUE, "future"],
  ["next Friday", "2027-01-01?"], ["next Tuesday", "2027-01-05"], ["next Sunday", "2027-01-03?", SAT], ["next Saturday", "2027-01-09", SAT], ["next Monday", "2027-01-04?", SUN],
  ["this past Tuesday", "2026-12-22"], ["this coming Tuesday", "2027-01-05"], ["last week on Friday", "2026-12-25"], ["Friday of last week", "2026-12-25"],
  ["next week Monday", "2027-01-04"], ["last week Sunday", "2026-12-20?"],
  ["last fri", "2026-12-25?"], ["Good Friday", ""], ["every Tuesday", ""], ["on Tuesdays", ""], ["every other Friday", ""], ["the first Tuesday in May", "2026-05-05"],
  ["last Tuesday of the month", ""], ["Tuesday before last", ""], ["two Tuesdays ago", ""], ["Friday week", ""], ["a week ago Friday", "2026-12-18"], ["a week from Friday", ""],
  ["the day after last Friday", ""], ["he sat in the sun and got wed", ""], ["around Monday", "2026-12-28?"], ["before Friday", "2026-12-25?"],
  ["Monday or Wednesday", "2026-12-28? 2026-12-23?"], ["not Monday", "2026-12-28?"],
]);

table("counted days", [
  ["3 days ago", "2026-12-26"], ["a week ago", "2026-12-22"], ["two weeks ago", "2026-12-15"], ["in 3 weeks", "2027-01-19", TUE, "future"], ["in 3 weeks", "2027-01-19?"],
  ["a week from today", "2027-01-05"], ["3 days from now", "2027-01-01"], ["2 weeks from tomorrow", "2027-01-13"], ["a couple of days ago", "2026-12-27?"],
  ["a month ago", "2026-11-29?"], ["a year ago", "2025-12-29?"], ["a few days ago", ""], ["2.5 days ago", ""], ["1 1/2 weeks ago", ""], ["about 3 weeks ago", "2026-12-08?"],
  ["2 days before Friday", ""], ["rode for 3 days", ""], ["every 6 weeks", ""], ["a week ago yesterday", ""], ["twice a week", ""],
  ["1 day ago", "2028-02-29", "2028-03-01"], ["twenty-one days ago", "2026-12-08"],
]);

table("written dates", [
  ["Nov 3", "2026-11-03"], ["November 3rd", "2026-11-03"], ["November 3rd, 2025", "2025-11-03"], ["3 November", "2026-11-03"], ["the 3rd of November", "2026-11-03"],
  ["November the 3rd", "2026-11-03"], ["11/3", "2026-11-03"], ["11/3/26", "2026-11-03"], ["11/3/2025", "2025-11-03"], ["2026-11-03", "2026-11-03"], ["Sept. 4", "2026-09-04"],
  ["Dec 29", TUE], ["Dec 30", "2025-12-30?"], ["Dec 30", "2026-12-30", TUE, "future"], ["Jan 3", "2026-01-03?"], ["Jan 3", "2027-01-03", TUE, "future"],
  ["Dec 30", "2026-12-30", "2027-01-05"], ["Feb 29", "2024-02-29?"], ["Feb 29", "2028-02-29?", TUE, "future"], ["2/29/28", "2028-02-29?", "2026-06-01"], ["2/29/2028", "2028-02-29"],
  ["Tuesday, Dec 29", TUE], ["Monday, Dec 29", `${TUE}?`], ["Thursday the 24th", "2026-12-24"],
  ["the 5th", "2026-12-05?"], ["the 24th", "2026-12-24"], ["the 30th", "2026-11-30?"], ["the 30th", "2026-12-30", TUE, "future"], ["the 31st", "2026-12-31", TUE, "future"],
  ["on the 5th of next month", "2027-01-05"], ["the 2nd horse", ""], ["the second one", ""], ["one of them", ""],
  ["Nov 3-5", "2026-11-03?"], ["Nov 3 or 4", "2026-11-03?"], ["the week after Nov 3", ""], ["around Nov 3", "2026-11-03?"],
  ["may I add a note", ""], ["we march at dawn", ""], ["May", ""], ["march", ""], ["she may need shoes", ""], ["you may 3 times", ""], ["3 may be lame", ""], ["on May 3", "2026-05-03"],
  ["May 3rd", "2026-05-03"], ["march 3 miles", ""], ["May 2026", ""], ["1/2 scoop", ""], ["1 1/2 hours", ""], ["gave 1/2 a tube", ""], ["1/4", "2026-01-04?"], ["24/7", ""],
  ["temp 101.2", ""], ["120/80", ""], ["Penny cost a penny", ""], ["$11/3", ""], ["paid 3,000 on 11/3.", "2026-11-03"],
]);

test("impossible days are listed, not returned", () => {
  for (const text of ["Feb 30", "2/30", "2026-02-29", "April 31st", "13/1/2026", "the 32nd"]) {
    assert.equal(days(text, TUE), "", text);
    assert.equal(badDates(text, TUE).length, 1, text);
  }
  assert.deepEqual(badDates("Feb 30", TUE), [{ raw: "Feb 30", from: 0, to: 6 }]);
  assert.equal(badDates("Nov 3", TUE).length, 0);
});

test("places point at the words read", () => {
  const text = "Dusty’s shoes last Tuesday, then Nov 3";
  assert.deepEqual(datesIn(text, WED, "past").map((d) => text.slice(d.from, d.to)), ["last Tuesday", "Nov 3"]);
});

test("periods", () => {
  const rows = [
    ["this week", "2026-12-27..2027-01-02"], ["last week", "2026-12-20..2026-12-26"], ["next week", "2027-01-03..2027-01-09"], ["this week", "2027-01-03..2027-01-09", SUN], ["this week", "2026-12-27..2027-01-02", SAT],
    ["this month", "2026-12-01..2026-12-31"], ["last month", "2026-12-01..2026-12-31", SUN], ["next month", "2027-01-01..2027-01-31"], ["last month", "2028-02-01..2028-02-29", "2028-03-15"],
    ["this year", "2026-01-01..2026-12-31"], ["last year", "2025-01-01..2025-12-31"], ["so far this year", `2026-01-01..${TUE}`], ["today", `${TUE}..${TUE}`],
    ["in November", "2026-11-01..2026-11-30"], ["in November 2025", "2025-11-01..2025-11-30"], ["November 2025", "2025-11-01..2025-11-30"], ["in March", "2026-03-01..2026-03-31"],
    ["last December", "2025-12-01..2025-12-31"], ["in December", "2026-12-01..2026-12-31"], ["last 30 days", `2026-11-30..${TUE}`], ["past 2 weeks", `2026-12-16..${TUE}`],
    ["in the past month", `2026-11-30..${TUE}`], ["since June", `2026-06-01..${TUE}`], ["since last June", `2026-06-01..${TUE}`], ["since Nov 3", `2026-11-03..${TUE}`],
    ["since last month", `2026-11-01..${TUE}`], ["since 2025", `2025-01-01..${TUE}`], ["since Monday", `2026-12-28..${TUE}`], ["in 2025", "2025-01-01..2025-12-31"],
    ["since Tuesday", ""], ["since the accident", ""], ["end of last month", ""], ["the first week of June", ""], ["week before last", ""], ["from June to August", ""], ["June and July", ""],
    ["may I ask", ""], ["horses that march", ""], ["for 2025 dollars", ""], ["in May", "2026-05-01..2026-05-31"], ["on May 3", ""], ["$2025", ""],
  ];
  for (const [text, want, today = TUE] of rows) assert.equal(periodsIn(text, today).map((p) => `${p.start}..${p.end}`).join(" "), want, text);
  assert.equal(periodsIn("Spend In November?", TUE)[0].words, "In November");
});

test("clock times", () => {
  const rows = [
    ["3pm", "15:00"], ["3:30 pm", "15:30"], ["12am", "00:00"], ["12 p.m.", "12:00"], ["noon", "12:00"], ["midnight", "00:00?"], ["at 9", "09:00?"], ["14:00", "14:00"],
    ["07:30", "07:30"], ["3:30", "03:30?"], ["9 in the morning", "09:00"], ["8 at night", "20:00"], ["around 3pm", "15:00?"], ["3-4pm", "16:00?"], ["between 3 and 4pm", "16:00?"],
    ["half past 3", ""], ["quarter to 4pm", ""], ["at 101.2", ""], ["at 1200 lbs", ""], ["at 5 years old", ""], ["at 9 dollars", ""], ["at $9", ""], ["at 11/3", ""],
    ["13pm", ""], ["25:00", ""], ["ran 1:05.3", ""], ["Nov 3", ""],
  ];
  for (const [text, want] of rows) assert.equal(timesIn(text).map((t) => `${t.time}${t.sure ? "" : "?"}`).join(" "), want, text);
});

table("a second part that changes the day", [
  ["next month on the 5th", "2027-01-05"], ["last month on the 12th", "2026-11-12"], ["on the 24th and 25th", "2026-12-24?"], ["Nov 3rd and 4th", "2026-11-03?"],
  ["3 weeks ago on Monday", ""], ["Monday 3 weeks ago", ""], ["in two weeks on Friday", ""], ["every month on the 1st", ""], ["next year on March 3", ""],
  ["March 3 last year", ""], ["Nov 3 '25", ""], ["3 November '25", ""], ["11/3 2025", ""], ["last November 3rd", "2026-11-03?"], ["a week ago today", "2026-12-22"],
]);

test("a period is not taken from part of another phrase", () => {
  for (const text of ["a month from today", "a week ago today", "November '25", "in November '25"]) assert.deepEqual(periodsIn(text, TUE), [], text);
  assert.equal(periodsIn("in November of 2025", TUE)[0].start, "2025-11-01");
});

test("a day that was spoken of but not worked out is reported", () => {
  for (const text of ["Tuesday before last", "two Tuesdays ago", "every Tuesday", "3 weeks ago on Monday", "the other day", "a few days ago", "last weekend", "2 days before Friday", "March 3 last year", "the day after last Friday"]) {
    assert.deepEqual(datesIn(text, TUE, "past"), [], text);
    assert.ok(unreadDates(text, TUE).length > 0, text);
  }
  for (const text of ["shod Dusty", "Nov 3", "last Tuesday", "may I ask", "the 2nd horse"]) assert.deepEqual(unreadDates(text, TUE), [], text);
});
