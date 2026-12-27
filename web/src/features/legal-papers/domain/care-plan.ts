export type CarePlan = {
  id: string; mine: boolean; animal_id: string | null; horse: string; writer: string | null; guardian_member: string | null; guardian_name: string; guardian_contact: string | null; backup_name: string | null; backup_contact: string | null;
  money_cents: number | null; money_where: string | null; care: string | null; wishes: string | null; papers_at: string | null; shared_at: string | null; answer: "yes" | "no" | null; still_owner: boolean; updated_at: string;
};
export function planState(p: CarePlan): string {
  if (!p.still_owner) return "You no longer own this horse";
  if (!p.shared_at) return "Not shared";
  if (p.answer === "yes") return "They said yes";
  return p.answer === "no" ? "They said no" : "Waiting for an answer";
}
