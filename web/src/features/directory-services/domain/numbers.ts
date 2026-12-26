/** "+5", "-2" or "same" against the stretch of days before. */
export const change = (now: number, before: number): string => (now === before ? "same" : now > before ? `+${now - before}` : `-${before - now}`);
