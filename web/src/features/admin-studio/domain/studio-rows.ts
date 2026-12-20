export type AskRow = {
  id: string; ask_no: string; raw_text: string; status: string; created_at: string;
  decline_reason: string | null; duplicate_of: string | null;
};
export type SwitchRow = { key: string; enabled: boolean; description: string };
export type RuleRow = { key: string; value: string; label: string | null; description: string | null };
