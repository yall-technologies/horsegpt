import type { AuthorityRow, CompanyRow } from "./hauler-record";

const US_PHONE = 10;
const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").slice(-US_PHONE);

/** Is this USDOT number the member's own? Only if the cell or email they confirmed with us is the one on the federal record. */
export function haulerIsTheirs(me: { phone: string | null; email: string | null }, company: CompanyRow, permissions: AuthorityRow[]): boolean {
  const mine = digits(me.phone);
  const phones = [company.phone, company.cell_phone, ...permissions.map((p) => p.bus_telno)].map(digits);
  const email = me.email?.trim().toLowerCase();
  return (mine.length === US_PHONE && phones.includes(mine)) || (Boolean(email) && email === company.email_address?.trim().toLowerCase());
}
