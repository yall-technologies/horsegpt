// Text lengths and choice lists the database itself checks (20261226090300). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { name: 80, title: 120, body: 160, amount: 40, aisle: 40, needs: 1000, note: 1000, ride: 500, time: 20, place: 200, handle: 40 } as const;
export const LIST = { homes: 20, people: 200, lists: 60, items: 500, meals: 60, chores: 200, dates: 200, rides: 100, allowance: 300 } as const;
export const DAYS_MOST = 365, WEEK = 7;
export const LIST_KIND = { grocery: "Shopping", todo: "To do", packing: "Packing" } as const;
export const MEAL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" } as const;
export const ROLE = { adult: "Adult", kid: "Child" } as const;
export const DATE_KIND = { birthday: "Birthday", anniversary: "Anniversary", bill: "Bill", repair: "Repair or upkeep", appointment: "Appointment", school: "School", other: "Something else" } as const;
export const REPEATS = { no: "Just once", week: "Every week", month: "Every month", year: "Every year" } as const;
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
export const wordOf = (list: Record<string, string>, key: string | null) => (key ? list[key] ?? key : null);
