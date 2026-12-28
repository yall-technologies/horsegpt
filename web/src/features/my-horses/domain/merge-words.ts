const BUSY: Record<string, string> = {
  animal_ties: "another person is on it", horse_shares: "it’s shared with someone", listings: "it has a sale ad", animal_transfers: "it’s being handed over", animal_leases: "it has a lease",
  animal_liens: "money is owed on it", animal_disputes: "its ownership is being argued", racing_partnerships: "it has racing partners", ownership_changes: "its owner changed", entries: "it’s entered in a show",
  event_waitlist: "it’s in line for a full class",
  race_entries: "it’s entered in a race", bookings: "it has a booking", stall_bookings: "it has a stall booked", client_contracts: "it has a contract", invoice_lines: "it’s on a bill", board_plans: "it has a boarding plan",
  breedings: "it has breeding records", planned_crosses: "it’s in a planned cross", barn_horses: "it’s on a barn’s list", barn_charges: "a barn has a charge on it", sale_results: "it has a sale result", provider_horses: "a vet or farrier has it on their list", horse_links: "it’s tied to a registry page",
};

/** Why two copies can't go together, in plain words, from what the database answered. */
export function mergeRefusal(problem: string): string {
  const busy = problem.match(/HG_BUSY: (\w+)/)?.[1];
  if (busy) return `The other copy can't go in yet because ${BUSY[busy] ?? "something else still uses it"}. Finish or remove that first, or keep the other copy instead.`;
  if (problem.includes("HG_DIFFERENT")) return "These look like two different horses: the foaling year, registry record or kind of animal doesn't match.";
  if (problem.includes("HG_ALREADY")) return "One of these was already put together with another horse. Take that apart first.";
  if (problem.includes("HG_OFF")) return "Putting copies together is switched off right now.";
  if (problem.includes("HG_NOT_ALLOWED") || problem.includes("HG_BAD_VALUE")) return "Pick two horses that are both yours.";
  return "Nothing changed. Check your signal and try again.";
}

/** What moved, and what stayed because the horse already had its own. */
export function mergeDone(moved: number, left: number): string {
  const lines = (n: number) => (n === 1 ? "1 record" : `${n} records`);
  return `Put together. ${lines(moved)} moved here.${left ? ` ${lines(left)} stayed on the other copy because this horse already has its own.` : ""}`;
}
