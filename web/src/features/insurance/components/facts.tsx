import type { ReactNode } from "react";
import { dollars } from "@features/money";

/** One "label value" pair. Nothing at all when there is no value. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return <div className="flex flex-wrap gap-x-2"><dt className="text-muted">{label}</dt><dd className="long-text min-w-0 font-semibold">{children}</dd></div>;
}
export const Own = ({ children }: { children: ReactNode }) => <span data-no-translate>{children}</span>;
export const amount = (cents: number | null | undefined) => (cents === null || cents === undefined ? null : <span className="num">{dollars(cents)}</span>);

/** The insurer's claim line as one big button. */
export function CallLine({ phone }: { phone: string | null }) {
  if (!phone) return null;
  return (
    <p><a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline"><span>Call the claim line</span> <span className="num">{phone}</span></a></p>
  );
}
