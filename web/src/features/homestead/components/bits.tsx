import { Field as Box, Select } from "@/components/care/fields";
import { SureForm } from "@core/ui/sure-form";
import { removeHomeRow } from "../actions/remove";
import type { Person } from "../services/rows";

export const CARD = "grid content-start gap-2 rounded-[14px] border border-line bg-card px-4 py-3";
/** Picks someone in the household. */
export const PickPerson = ({ id, name, label, none, people }: { id: string; name: string; label: string; none: string; people: Person[] }) => (
  <Box label={label} htmlFor={id}><Select id={id} name={name}><option value="">{none}</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Box>
);
export const Remove = ({ id, what }: { id: string; what: "list" | "item" | "meal" | "chore" | "allowance" | "date" | "ride" }) => <SureForm action={removeHomeRow} hidden={{ id, what }} label="Remove" sure="Tap again to remove" />;
export const NotLoaded = () => <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>;
