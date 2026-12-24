// Sample answer of admin_come_back() for the dev stand-in: made-up counts.
const back = (rows) => rows.map(([day, could, on_day, later]) => ({ day, could, on_day, later }));
export const comeBack = () => ({
  days: [1, 7, 30], counted_since: "2026-11-02", members: 60, with_horse: 41, active: { today: 18, week: 34, month: 52 },
  all: back([[1, 58, 20, 43], [7, 48, 9, 30], [30, 20, 3, 11]]),
  by_horse: [[1, 38, 33], [7, 32, 25], [30, 14, 10]].map(([day, could, later]) => ({ early_horse: true, day, could, later }))
    .concat([[1, 20, 10], [7, 16, 5], [30, 6, 1]].map(([day, could, later]) => ({ early_horse: false, day, could, later }))),
  weeks: [
    { week: "2026-12-21", joined: 4, with_horse: 2, back: back([[1, 2, 1, 1]]) },
    { week: "2026-12-14", joined: 8, with_horse: 6, back: back([[1, 8, 3, 6], [7, 3, 1, 2]]) },
    { week: "2026-11-09", joined: 20, with_horse: 14, back: back([[1, 20, 8, 15], [7, 20, 4, 12], [30, 20, 3, 11]]) },
  ],
});
