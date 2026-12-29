// A new id made on the phone, also on older browsers and on pages without a secure connection.
const PATTERN = "10000000-1000-4000-8000-100000000000";
const HEX = 16;
const BITS = 4;
export const newId = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID()
  : PATTERN.replace(/[018]/g, (c) => (Number(c) ^ ((crypto.getRandomValues(new Uint8Array(1))[0] ?? 0) & (HEX - 1) >> (Number(c) / BITS))).toString(HEX)));
