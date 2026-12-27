// The words and shape of one form. Every add, change and answer box in the barn manager is one of these,
// so there is one form to draw them (components/form-button.tsx) and one action to save them (actions/save-form.ts).
export type Option = { value: string; label: string };

/** Where a pick list's choices come from. The page loads them once and hands them to its forms. */
export type OptionKey =
  | "people" | "clients" | "horses" | "places" | "sites" | "tools" | "stock" | "barns" | "bookable"
  | "siteKinds" | "areaKinds" | "pinKinds" | "titles" | "duties" | "toolKinds" | "requestKinds" | "fieldJobs" | "operations" | "feedUnits" | "checklistKinds";
export type Options = Partial<Record<OptionKey, Option[]>>;

export type FieldKind =
  | "text" | "long" | "number" | "whole" | "money" | "date" | "time" | "when" | "choice" | "many" | "days" | "check" | "photos" | "file" | "spot" | "pin";
export type FieldSpec = {
  key: string; label: string; kind: FieldKind;
  hint?: string; required?: boolean; max?: number; min?: number; ex?: string; half?: boolean;
  from?: OptionKey; fixed?: readonly Option[]; none?: string; starts?: string | number | boolean | readonly string[];
};

export type FormSpec = {
  /** A table row (insert, or change when an id is given), or a database function that does the work. */
  table?: string; fn?: string;
  /** The same work as `fn`, taking a `ref` so a phone that sends it twice only changes things once. */
  once?: string;
  /** Columns that make a row the only one of its kind: saving again changes it. */
  one?: string;
  /** For a function that answers with a word instead of failing: what each word that is not a yes means. */
  not?: Readonly<Record<string, string>>;
  title: string; change?: string; save?: string; saved: string; gone?: string;
  fields: readonly FieldSpec[];
  /** Last touch before saving, for the few forms whose columns depend on each other. */
  prep?: (v: Values) => Values;
};
export type Values = Record<string, unknown>;

export const opt = (value: string, label: string): Option => ({ value, label });
