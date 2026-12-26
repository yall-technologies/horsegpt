import type { ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import type { IconName } from "@core/ui/icons";

type Props = { state: "ok" | "missing" | "error"; count: number; what: string; icon?: IconName; empty: string; hint?: ReactNode; action?: { label: string; href: string }; children: ReactNode };

/** A list that says so when it didn't load, and says what to do first when nothing is in it. */
export function Listing({ state, count, what, icon, empty, hint, action, children }: Props) {
  if (state === "error") return <p role="alert" className="error-box">{what} didn&rsquo;t load. Reload the page to try again.</p>;
  return count === 0 ? <EmptyState icon={icon} title={empty} body={hint} action={action} /> : children;
}
