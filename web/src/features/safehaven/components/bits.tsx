import type { ReactNode } from "react";
import { Field as Box, Select } from "@/components/care/fields";
import { US_STATES } from "@core/config/states";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { Tabs } from "@core/ui/tabs";
import { removeSafeRow } from "../actions/remove";
import type { Named } from "../services/rows";

export const CARD = "grid content-start gap-2 rounded-[14px] border border-line bg-card px-4 py-3";
export const PAGE = "mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6";
const TABS = [{ key: "office", label: "Rescue horses", href: "/rescue/office" }, { key: "fosters", label: "Foster homes", href: "/rescue/office/fosters" }, { key: "retired", label: "Retired horses", href: "/rescue/retired" }, { key: "help", label: "Get help", href: "/rescue/help" }, { key: "homes", label: "Horses that need a home", href: "/community/rescue" }];

export const NotLoaded = () => <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>;
export const Remove = ({ id, what, label = "Remove", sure = "Tap again to remove" }: { id: string; what: "horse" | "note" | "foster" | "retiree" | "ask"; label?: string; sure?: string }) => <SureForm action={removeSafeRow} hidden={{ id, what }} label={label} sure={sure} />;
/** The Admin switch every SafeHaven screen sits behind. */
export const Switched = ({ children }: { children: () => ReactNode | Promise<ReactNode> }) => <AppSwitch on="app_safehaven" name="SafeHaven">{children}</AppSwitch>;
export const Head = ({ title, sub, tab, action }: { title: string; sub: string; tab: "office" | "fosters" | "retired" | "help"; action?: ReactNode }) => <div><PageHeader title={title} sub={sub} action={action} /><Tabs label="SafeHaven" items={TABS} current={tab} /></div>;
/** Picks one of the member's saved things. One that isn't in their own list, because someone else on the farm picked it, stays as it is. */
export function PickNamed({ id, name, label, hint, none, items, value }: { id: string; name: string; label: string; hint?: string; none: string; items: Named[]; value?: string | null }) {
  const theirs = value && !items.some((i) => i.id === value);
  if (!items.length) return value ? <input type="hidden" name={name} value={value} /> : null;
  return <Box label={label} htmlFor={id} hint={hint}><Select id={id} name={name} defaultValue={value ?? ""}><option value="">{none}</option>{theirs && <option value={value}>The one picked now</option>}{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Box>;
}
export const PickState = ({ id, value, none = "Not said" }: { id: string; value?: string | null; none?: string }) => (
  <Box label="State" htmlFor={id}><Select id={id} name="state" defaultValue={value ?? ""}><option value="">{none}</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Box>
);
/** A choice from one of the app's lists. */
export const PickWord = ({ id, name, label, list, value, none, hint }: { id: string; name: string; label: string; list: Record<string, string>; value?: string | null; none?: string; hint?: string }) => (
  <Box label={label} htmlFor={id} hint={hint}><Select id={id} name={name} defaultValue={value ?? ""}>{none && <option value="">{none}</option>}{Object.entries(list).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
);
