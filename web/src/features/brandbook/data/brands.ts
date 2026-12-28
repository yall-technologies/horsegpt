import "server-only";
import { readRows } from "@features/cattle-stock/server";
import type { Brand, Inspection } from "../domain/types";

// Reads for the brand screens. The access rules in the database decide what comes back.
const BRAND = "id,owner_id,barn_id,animal_id,brand_label,reads_as,sits_on,species,state,reg_number,registered_to,renews_on,notes,drawing,inspected_on";
const INSPECTION = "id,owner_id,barn_id,brand_id,inspected_on,reason,inspector,certificate,state,going_to,good_until,head,notes,animals:brand_inspection_animals(stock_id,animal_id)";

export const allBrands = () => readRows<Brand>("brandbook_marks", (sb, a, b) => sb.from("brandbook_marks").select(BRAND).order("brand_label").order("id").range(a, b));
export const allInspections = () => readRows<Inspection>("brand_inspections", (sb, a, b) => sb.from("brand_inspections").select(INSPECTION).order("inspected_on", { ascending: false }).order("id").range(a, b));
