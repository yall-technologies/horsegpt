import type { ReactNode } from "react";
import { dollars } from "@features/money";

/** One "label value" pair. Nothing at all when there is no value. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return <div className="flex flex-wrap items-baseline gap-x-2"><dt className="text-muted">{label}</dt><dd className="long-text min-w-0 font-semibold">{children}</dd></div>;
}
export const Own = ({ children }: { children: ReactNode }) => <span data-no-translate>{children}</span>;
export const amount = (cents: number | null | undefined) => (cents === null || cents === undefined ? null : <span className="num">{dollars(cents)}</span>);
