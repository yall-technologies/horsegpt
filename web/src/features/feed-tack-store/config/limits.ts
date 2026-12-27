export const FIELD = { short: 40, name: 60, line: 120, address: 300, long: 500, note: 1000 } as const;
export const LIST_MAX = 1000;
export const TERMS_MAX = 120, STATEMENT_DAY_MAX = 28, TAX_MAX = 20, QTY_MAX = 9999, REPEAT_DAYS_MAX = 365;
export const DELIVER_AHEAD = 28;
export const MONTH_DAYS = 30, WEEK_DAYS = 7;
export const REPEAT_START = 30;
export const PAID_HOW: Record<string, string> = { cash: "Cash", check: "Check", card: "Card", other: "Another way" };
export const ENTRY_WORDS = { charge: "Charge", payment: "Payment", credit: "Credit" } as const;
export const SPECIAL_WORDS = { ordered: "Ordered in", arrived: "Here, waiting for pickup", done: "Picked up", cancelled: "Called off" } as const;
export const MANY_ITEMS = 12, PAST_SHOWN = 20, ACCOUNT_BATCH = 200;
/** Only the paper prints: not the menus, not the buttons. */
export const PRINT = "@media print { @page { margin: 12mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } .paper { border: 0 !important; padding: 0 !important; font-size: 11pt; line-height: 1.35 } }";
/** How often a repeat order can go, by days. */
export const EVERY: Record<string, string> = { "7": "Every week", "14": "Every 2 weeks", "21": "Every 3 weeks", "28": "Every 4 weeks", "30": "Every 30 days", "42": "Every 6 weeks", "60": "Every 60 days", "90": "Every 90 days" };
export const everyWords = (days: number): string => EVERY[String(days)] ?? `Every ${days} days`;
export const NEXT_FIRST = 14;
