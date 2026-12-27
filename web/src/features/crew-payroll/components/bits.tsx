import type { ReactNode } from "react";

export const Options = ({ list }: { list: Record<string, string> }) => <>{Object.entries(list).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</>;
export const Tick = ({ name, label, on }: { name: string; label: string; on?: boolean }) => (
  <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} value="1" defaultChecked={on} className="h-6 w-6 shrink-0 accent-[#095751]" /><span className="min-w-0">{label}</span></label>
);
export const Row = ({ children }: { children: ReactNode }) => <li className="grid min-w-0 gap-2 rounded-[14px] border border-line bg-card px-4 py-3">{children}</li>;
export const Part = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => <section id={id} aria-labelledby={`${id}-title`} className="grid min-w-0 scroll-mt-24 gap-3"><h2 id={`${id}-title`}>{title}</h2>{children}</section>;
/** "8 hours", "1 hour", "7.5 hours". */
export const hoursWords = (n: number | string) => `${Number(n).toLocaleString("en-US")} ${Number(n) === 1 ? "hour" : "hours"}`;
/** A typed name and phone are never translated. */
export const Name = ({ children }: { children: ReactNode }) => <span className="long-text" data-no-translate>{children}</span>;
