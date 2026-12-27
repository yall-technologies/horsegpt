import { US_STATES } from "@core/config/states";

// Text lengths and choice lists the database itself checks (20261227030000 to 030300). Rules an admin changes are system_settings, crew_pay_rules and crew_paper_kinds rows.
export const FIELD = { name: 120, title: 120, phone: 40, email: 200, line: 200, why: 200, note: 1000, long: 2000, terms: 4000, answer: 500, help: 400, key: 40 } as const;
export const LIST = { places: 50, jobs: 50, people: 500, hours: 2000, lines: 500 } as const;
export const STAGE = { new: "New", talking: "Talking", interview: "Interview", references: "Checking references", offer: "Offer made", hired: "Hired", no: "Not this time" } as const;
/** The stages a person is moved to by hand. Hired comes from an offer they said yes to. */
export const MOVE_TO = { new: STAGE.new, talking: STAGE.talking, interview: STAGE.interview, references: STAGE.references, offer: STAGE.offer, no: STAGE.no } as const;
export const HIRE_AGAIN = { yes: "Yes", no: "No", unsure: "Not sure" } as const;
export const HIRED_AS = { employee: "Employee", contractor: "Contractor" } as const;
export const PAY_BY = { hour: "By the hour", day: "By the day", job: "By the job", month: "By the month" } as const;
export const PER = { hour: "an hour", day: "a day", job: "a job", month: "a month" } as const;
export const OFFER = { draft: "Not sent yet", sent: "Waiting for an answer", yes: "Said yes", no: "Said no", taken_back: "Taken back" } as const;
export const WORK_KIND = { farm: "Farm work (growing, raising, haying, caring for stock on a farm)", other: "Other work (boarding, lessons, shows, training)" } as const;
export const WORK_KIND_SHORT = { farm: "Farm work", other: "Other work" } as const;
export const WEEK_DAY = { 0: "Sunday", 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday", 6: "Saturday" } as const;
export const AGREEMENT = { draft: "Not sent yet", sent: "Waiting for their yes", agreed: "Agreed", ended: "Ended" } as const;
export const CREDIT = { earned: "Earned by working", used: "Took a lesson" } as const;
export const RUN = { draft: "Being worked out", approved: "Approved, not paid yet", paid: "Paid", taken_back: "Taken back" } as const;
export const PAID_HOW = { check: "Check", cash: "Cash", transfer: "Bank transfer", card: "Card", wallet: "Cash wallet", other: "Other" } as const;
export const PAPER_WHO = { everyone: "Everybody", employee: "Employees", contractor: "Contractors", h2a: "H-2A workers", under_18: "Under 18", student: "Working students" } as const;
/** Said when typed words can't go to an under-18: the same rule as a message. */
export const YOUTH_SEND = "They are under 18. You can send them words here once they follow you or share your team, and a parent is linked to their account.";
/** The rule for a state without its own row. */
export const FEDERAL = "US";
export const STATES: Record<string, string> = Object.fromEntries(US_STATES);
export const keysOf = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];
export const wordOf = (list: Record<string, string>, key: string | null | undefined) => (key ? list[key] ?? key : null);
