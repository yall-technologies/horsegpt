/** The Money app's pages, in the order of its menu. "own" pages show only to people who can change the books. */
export const SECTIONS = [
  { key: "home", href: "/money", label: "Overview", own: false },
  { key: "list", href: "/money/list", label: "In and out", own: false },
  { key: "bills", href: "/money/bills", label: "Bills", own: true },
  { key: "budgets", href: "/money/budgets", label: "Budgets", own: true },
  { key: "invoices", href: "/money/invoices", label: "Invoices", own: true },
  { key: "shared", href: "/money/shared", label: "Co-owners", own: true },
  { key: "reports", href: "/money/reports", label: "Reports", own: false },
  { key: "tax", href: "/money/year-end", label: "Taxes", own: false },
  { key: "more", href: "/money/more", label: "More", own: true },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];
