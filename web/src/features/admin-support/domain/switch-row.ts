// One switch (horsegpt.feature_flags) as the admin Switches tab shows it.
export type SwitchRow = {
  key: string; enabled: boolean; touches_money: boolean; description: string;
  changed_at: string | null; note: string | null;
};
