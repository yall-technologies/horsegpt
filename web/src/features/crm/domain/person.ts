export type Person = {
  id: string | null; member_id: string | null; name: string | null; phone: string | null; email: string | null; stage: string; tags: string[]; source: string;
  do_not_contact: boolean; next_on: string | null; next_what: string | null; shares: boolean; texts: boolean; emails: boolean; follows: boolean; since: string; total: number;
};

export function whatTheyAre(p: Pick<Person, "member_id" | "source" | "shares" | "follows">): string {
  if (p.shares) return p.source === "client" ? "Client who shares contact" : "Follower who shares contact";
  if (p.source === "client") return "Client";
  if (p.member_id) return p.follows ? "Follower, not sharing contact" : "Not sharing contact";
  return p.source === "import" ? "Brought in from a file" : "Added by hand";
}
export const nameShown = (name: string | null): string => name?.trim() || "No name yet";
