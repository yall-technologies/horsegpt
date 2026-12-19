const SUFFIX = ["th", "st", "nd", "rd"] as const;
const BASE = 10;
/** 11th, 12th and 13th break the 1st/2nd/3rd pattern. */
const TEENS_END = 14;

export const ordinal = (n: number) => {
  const last = n % BASE;
  const lastTwo = n % 100;
  const teen = lastTwo > BASE && lastTwo < TEENS_END;
  return `${n}${SUFFIX[!teen && last < SUFFIX.length ? last : 0]}`;
};
