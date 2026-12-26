// What the federal carrier lists say about one USDOT number, in the few facts a horse owner needs.
export type CompanyRow = { status_code?: string; legal_name?: string; phy_state?: string; phone?: string; cell_phone?: string; email_address?: string };
export type AuthorityRow = { op_auth_type?: string; op_auth_status?: string; min_cov_amount?: string; bipd_file?: string; bus_telno?: string };
export type HaulerFacts = { legalName: string; state: string | null; companyActive: boolean; forHire: boolean; insuredCents: number; requiredCents: number };

const CENTS = 100;
const cents = (dollars: string | undefined) => Math.round((Number(dollars) || 0) * CENTS);

/** The facts from both lists. The insurance figures come only from hauling permissions that are active, never from a broker's. */
export function haulerFacts(company: CompanyRow, permissions: AuthorityRow[]): HaulerFacts {
  const active = permissions.filter((p) => /^motor carrier/i.test(p.op_auth_type ?? "") && /^active$/i.test(p.op_auth_status ?? ""));
  return {
    legalName: (company.legal_name ?? "").trim().slice(0, 200) || "Name not listed",
    state: /^[A-Z]{2}$/.test(company.phy_state ?? "") ? company.phy_state! : null,
    companyActive: company.status_code === "A",
    forHire: active.length > 0,
    insuredCents: Math.max(0, ...active.map((p) => cents(p.bipd_file))),
    requiredCents: Math.max(0, ...active.map((p) => cents(p.min_cov_amount))),
  };
}
