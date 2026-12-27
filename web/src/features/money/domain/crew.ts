// Words and sizes for the people a set of books pays.
export const WORKER_TYPES = { contractor: "Contractor", employee: "Employee", trade: "Vet, farrier or other trade" } as const;
export const PAY_BY = { hour: "By the hour", day: "By the day", job: "By the job", month: "By the month" } as const;
export type WorkerType = keyof typeof WORKER_TYPES;
export type PayBy = keyof typeof PAY_BY;
export const WORKER_KEYS = Object.keys(WORKER_TYPES) as WorkerType[];
export const PAY_BY_KEYS = Object.keys(PAY_BY) as PayBy[];

/** The main job on a person, in the words of how they are paid. */
export const WORK_WORDS = {
  hour: { add: "Add hours", many: "Hours", rate: "Pay for one hour ($)", per: "an hour" },
  day: { add: "Add days", many: "Days", rate: "Pay for one day ($)", per: "a day" },
  job: { add: "Add a job", many: "Jobs", rate: "Pay for one job ($)", per: "a job" },
  month: { add: "Add a month", many: "Months", rate: "Pay for one month ($)", per: "a month" },
} as const satisfies Record<PayBy, unknown>;

/** The database's own tops: the most one rate, one entry and one payment can be. */
export const CREW_LIMITS = { rateCents: 100_000_000, qty: 10_000, payCents: 2_000_000_000, what: 200, phone: 40 } as const;
export const NOT_PAYROLL = "This writes down work and pay. It doesn't run payroll, hold back tax or move money. Never type a tax or bank number here.";

export type Person = {
  id: string; name: string; type: WorkerType; payBy: PayBy; rateCents: number; phone: string | null; notes: string | null;
  formOnFile: boolean; userId: string | null; away: boolean;
};
export type Work = { id: string; day: string; qty: number; rateCents: number; cents: number; what: string | null; paid: boolean };
export type PayRun = { id: string; crewId: string; cents: number; paidOn: string; how: string | null };
