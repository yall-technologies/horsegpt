// Add or change the cell number on your account (Admin switch phone_signin). A code is texted to the new number;
// the number only changes once the code is typed in. One account per number.
export type CellState = { error?: string; field?: string; sent?: string; sentAt?: number; done?: string; fields?: Record<string, string> };

export const off = (): CellState => ({ error: "Cell numbers aren't switched on yet." });
