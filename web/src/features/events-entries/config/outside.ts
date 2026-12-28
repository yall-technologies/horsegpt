export const OUTSIDE_STATUS = [{ key: "planned", label: "Planning to enter" }, { key: "entered", label: "Entered" }, { key: "paid", label: "Entered and paid" }, { key: "scratched", label: "Scratched" }] as const;
export const outsideLabel = (key: string) => OUTSIDE_STATUS.find((s) => s.key === key)?.label ?? key;
