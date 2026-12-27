// The columns each AcreBook screen reads. The database's access rules decide which rows come back.
export type Parcel = {
  id: string; owner_id: string; farm_id: string | null; parcel_label: string; map_json: unknown; status: string; acres: number | null; parcel_number: string | null; county: string | null; state: string | null;
  address: string | null; land_use: string | null; owner_name: string | null; owner_contact: string | null; owner_source: string | null; owner_source_url: string | null; owner_checked_on: string | null; notes: string | null;
};
export type Lease = {
  id: string; parcel_id: string; side: string; lease_use: string; other_name: string; other_contact: string | null; starts_on: string; ends_on: string | null; rent_cents: number | null; rent_every: string;
  rent_basis: string; units: number | null; terms: string | null; renew_by: string | null; renew_done_at: string | null; status: string;
};
export type RentRow = { id: string; lease_id: string; parcel_id: string; label: string; due_on: string; amount_cents: number; paid_cents: number | null; paid_on: string | null; paid_how: string; note: string | null };
export type LandDate = { id: string; parcel_id: string; kind: string; title: string; due_on: string; amount_cents: number | null; every_year: boolean; done_at: string | null; last_done_on: string | null; notes: string | null };
export type Value = { id: string; parcel_id: string; kind: string; label: string; valued_on: string; amount_cents: number; acres: number | null; source: string | null; source_url: string | null; notes: string | null };
export type Photo = { id: string; owner_id: string; parcel_id: string; kind: string; caption: string | null; taken_on: string | null; file_path: string; corners: unknown };
export type OnLand = { id: string; name: string };
export const COLS = {
  parcel: "id,owner_id,farm_id,parcel_label,map_json,status,acres,parcel_number,county,state,address,land_use,owner_name,owner_contact,owner_source,owner_source_url,owner_checked_on,notes",
  lease: "id,parcel_id,side,lease_use,other_name,other_contact,starts_on,ends_on,rent_cents,rent_every,rent_basis,units,terms,renew_by,renew_done_at,status",
  rent: "id,lease_id,parcel_id,label,due_on,amount_cents,paid_cents,paid_on,paid_how,note",
  date: "id,parcel_id,kind,title,due_on,amount_cents,every_year,done_at,last_done_on,notes",
  value: "id,parcel_id,kind,label,valued_on,amount_cents,acres,source,source_url,notes",
  photo: "id,owner_id,parcel_id,kind,caption,taken_on,file_path,corners",
} as const;
