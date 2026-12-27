import type { ReactNode } from "react";

const PRINT_CSS = `@media print { @page { margin: 14mm } aside, header, nav, .no-print, .field:has(select) { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } tr, li { break-inside: avoid } }`;

/** A Money page that prints: the menu and the buttons stay off the paper. */
export function PrintArea({ children }: { children: ReactNode }) {
  return <div className="print-sheet grid gap-6"><style>{PRINT_CSS}</style>{children}</div>;
}
