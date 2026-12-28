const US = /^1(\d{3})(\d{3})(\d{4})$/;
/** Saved digits as a person reads them. */
export const phoneWords = (digits: string): string => digits.replace(US, "($1) $2-$3");
/** The address that starts a call to a typed or saved number. */
export const callHref = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  return `tel:${US.test(digits) ? "+" : ""}${digits}`;
};
