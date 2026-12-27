// What a member can correct on an event, in the order people get it wrong.
export const FIX_FIELDS: { key: string; label: string; ask: "day" | "time" | "value" | "none" }[] = [
  { key: "starts_on", label: "First day", ask: "day" }, { key: "ends_on", label: "Last day", ask: "day" }, { key: "entries_close_at", label: "When entries close", ask: "time" },
  { key: "entries_open_at", label: "When entries open", ask: "time" }, { key: "venue", label: "Arena", ask: "value" }, { key: "address", label: "Street address", ask: "value" },
  { key: "city", label: "Town", ask: "value" }, { key: "state", label: "State (two letters)", ask: "value" }, { key: "name", label: "Event name", ask: "value" },
  { key: "producer_name", label: "Who puts it on", ask: "value" }, { key: "enter_how", label: "How to enter", ask: "value" }, { key: "contact", label: "Show office contact", ask: "value" },
  { key: "cancelled", label: "It's cancelled", ask: "none" }, { key: "report", label: "Something else is wrong", ask: "none" },
];
export const fixLabel = (key: string) => FIX_FIELDS.find((x) => x.key === key)?.label ?? key;
