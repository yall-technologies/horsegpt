import type { FormSpec } from "../spec";
import { HORSE_FORMS } from "./horses";
import { PEOPLE_FORMS } from "./people";
import { PLACE_FORMS } from "./places";
import { STOCK_FORMS } from "./stock";
import { WORK_FORMS } from "./work";

export const FORMS = { ...PLACE_FORMS, ...HORSE_FORMS, ...WORK_FORMS, ...STOCK_FORMS, ...PEOPLE_FORMS };
export type FormKey = keyof typeof FORMS;
export const formOf = (key: string): FormSpec | null => (Object.hasOwn(FORMS, key) ? FORMS[key as FormKey] : null);
