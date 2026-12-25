// What can decide an ownership dispute: the same four words the database accepts (animal_disputes.settled_how).
export const SETTLED_HOW = { parties: "Both sides agreed", registry_record: "The registry record", court_order: "A court order", staff: "HorseGPT staff decided" } as const;

export const isSettledHow = (v: string): v is keyof typeof SETTLED_HOW => Object.hasOwn(SETTLED_HOW, v);
