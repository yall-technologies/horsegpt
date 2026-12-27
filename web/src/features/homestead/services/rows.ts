// The columns each Homestead screen reads. The database's access rules decide which rows come back.
export type Person = { id: string; place_id: string; user_id: string | null; owner_id: string; name: string; role: string; status: string };
export type HomeList = { id: string; kind: string; name: string; closed_at: string | null };
export type Item = { id: string; list_id: string; body: string; amount: string | null; aisle: string | null; got_at: string | null };
export type Meal = { id: string; on_date: string; meal: string; dish: string; cook: string | null; needs: string | null };
export type Chore = { id: string; person_id: string | null; title: string; due_on: string; every_days: number | null; allowance_cents: number | null; done_at: string | null };
export type Allowance = { id: string; person_id: string; title: string; amount_cents: number; on_date: string };
export type HomeDate = { id: string; person_id: string | null; kind: string; title: string; due_on: string; repeats: string; amount_cents: number | null; notes: string | null; last_done_on: string | null };
export type Ride = { id: string; rider_id: string; driver_id: string | null; title: string; on_date: string; pick_up_time: string | null; pick_up_place: string | null; drop_off_place: string | null; notes: string | null };
export type Drive = { ride_id: string; on_date: string; title: string; rider: string; ask_name: string | null };
export const COLS = {
  person: "id,place_id,user_id,owner_id,name,role,status",
  list: "id,kind,name,closed_at",
  item: "id,list_id,body,amount,aisle,got_at",
  meal: "id,on_date,meal,dish,cook,needs",
  chore: "id,person_id,title,due_on,every_days,allowance_cents,done_at",
  allowance: "id,person_id,title,amount_cents,on_date",
  date: "id,person_id,kind,title,due_on,repeats,amount_cents,notes,last_done_on",
  ride: "id,rider_id,driver_id,title,on_date,pick_up_time,pick_up_place,drop_off_place,notes",
} as const;
