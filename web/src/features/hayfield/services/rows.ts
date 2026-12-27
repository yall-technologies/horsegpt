// The columns each HayField screen reads. The database's access rules decide which rows come back.
export type Field = {
  id: string; owner_id: string; farm_id: string | null; parcel_id: string | null; name: string; acres: number | null; field_use: string;
  crop: string | null; map_json: unknown; rest_days: number | null; notes: string | null; status: string; lat: number | null; lng: number | null;
};
export type Job = {
  id: string; field_id: string; kind: string; title: string; planned_on: string | null; done_on: string | null; product: string | null;
  label_number: string | null; rate: string | null; amount: number | null; unit: string | null; acres: number | null; expense_id: string | null;
  keep_off_until: string | null; hay_wait_until: string | null; who_did_it: string | null; notes: string | null;
};
export type Grazing = {
  id: string; field_id: string; group_name: string; animal_kind: string; head: number; average_lb: number | null; in_on: string; out_on: string | null;
  grass_in: number | null; grass_out: number | null; notes: string | null;
};
export type HayLot = {
  id: string; owner_id: string; farm_id: string | null; field_id: string | null; lot_label: string; status: string; tons: number | null; cutting_no: number | null;
  cut_on: string | null; baled_on: string | null; bales: number | null; bale_lb: number | null; bale_kind: string | null; moisture_pct: number | null;
  test_on: string | null; test_lab: string | null; protein_pct: number | null; adf_pct: number | null; ndf_pct: number | null; sugar_starch_pct: number | null;
  feed_value: number | null; stored_at: string | null; inventory_item_id: string | null; notes: string | null; gone_on: string | null; gone_how: string | null;
};
export type Water = {
  id: string; owner_id: string; farm_id: string | null; field_id: string | null; name: string; kind: string; right_number: string | null; reading_unit: string | null;
  turn_every_days: number | null; next_turn_on: string | null; turn_hours: number | null; notes: string | null;
};
export type WaterLog = { id: string; water_id: string; on_date: string; reading: number | null; hours: number | null; notes: string | null };
export const COLS = {
  field: "id,owner_id,farm_id,parcel_id,name,acres,field_use,crop,map_json,rest_days,notes,status,lat,lng",
  job: "id,field_id,kind,title,planned_on,done_on,product,label_number,rate,amount,unit,acres,expense_id,keep_off_until,hay_wait_until,who_did_it,notes",
  grazing: "id,field_id,group_name,animal_kind,head,average_lb,in_on,out_on,grass_in,grass_out,notes",
  lot: "id,owner_id,farm_id,field_id,lot_label,status,tons,cutting_no,cut_on,baled_on,bales,bale_lb,bale_kind,moisture_pct,test_on,test_lab,protein_pct,adf_pct,ndf_pct,sugar_starch_pct,feed_value,stored_at,inventory_item_id,notes,gone_on,gone_how",
  water: "id,owner_id,farm_id,field_id,name,kind,right_number,reading_unit,turn_every_days,next_turn_on,turn_hours,notes",
  log: "id,water_id,on_date,reading,hours,notes",
} as const;
