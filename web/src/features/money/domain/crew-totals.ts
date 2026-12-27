import { CENTS } from "../config/money-limits";
import type { PayRun, Person } from "./crew";

export const sumCents = (rows: { cents: number }[]) => rows.reduce((n, r) => n + r.cents, 0);
export const paidInYear = (runs: PayRun[], crewId: string, year: number) => sumCents(runs.filter((r) => r.crewId === crewId && r.paidOn.startsWith(`${year}-`)));
/** A contractor paid this much or more in one year may need a 1099-NEC. dollarsAt is the Admin setting. */
export const mayNeed1099 = (p: Person, paidCents: number, dollarsAt: number) => p.type === "contractor" && paidCents > 0 && paidCents >= dollarsAt * CENTS;
