// The rows this app reads, as the database gives them. Dates are YYYY-MM-DD.
export type Point = [number, number];
export type Brand = {
  id: string; owner_id: string; barn_id: string | null; animal_id: string | null; brand_label: string; reads_as: string | null; sits_on: string | null; species: string | null; state: string | null;
  reg_number: string | null; registered_to: string | null; renews_on: string | null; notes: string | null; drawing: Point[][] | null; inspected_on: string | null;
};
export type Inspection = {
  id: string; owner_id: string; barn_id: string | null; brand_id: string | null; inspected_on: string; reason: string | null; inspector: string | null; certificate: string | null; state: string | null;
  going_to: string | null; good_until: string | null; head: number | null; notes: string | null; animals: { stock_id: string | null; animal_id: string | null }[];
};
export type Paper = { id: string; name: string; url: string };
export type Choice = { id: string; label: string };
