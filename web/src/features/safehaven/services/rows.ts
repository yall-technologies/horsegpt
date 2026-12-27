// The columns each SafeHaven screen reads. The database's access rules decide which rows come back.
export type Horse = {
  id: string; owner_id: string; farm_id: string | null; animal_id: string | null; horse_name: string | null; title: string; status: string; stage: string; came_how: string | null; came_from: string | null; intake_on: string | null;
  condition: string | null; foster_id: string | null; listing_id: string | null; fee_cents: number | null; adopted_on: string | null; next_check_on: string | null; check_done_at: string | null; created_at: string;
};
export type Foster = { id: string; owner_id: string; farm_id: string | null; name: string; phone: string | null; email: string | null; city: string | null; state: string | null; spaces: number | null; notes: string | null; status: string };
export type Note = { id: string; owner_id: string; on_date: string; kind: string; body: string; cost_cents: number | null };
export type Agreement = { id: string; owner_id: string; case_id: string | null; adopter_id: string | null; horse_name: string; fee_cents: number | null; terms: string; answer: string | null; answered_at: string | null; typed_name: string | null; taken_back_at: string | null; created_at: string };
export type Retiree = {
  id: string; owner_id: string; farm_id: string | null; animal_id: string | null; horse_name: string; place_name: string | null; place_contact: string | null; month_cents: number | null; next_board_on: string | null;
  started_on: string | null; last_visit_on: string | null; notes: string | null; status: string;
};
export type Ask = { id: string; needs: string[]; state: string; horses: number | null; story: string | null; status: string; created_at: string };
export type Program = { id: string; name: string; needs: string[]; states: string[]; what_it_does: string; how_to_ask: string | null; url: string | null; source_url: string; checked_on: string; active: boolean };
export type Named = { id: string; name: string };
export const COLS = {
  horse: "id,owner_id,farm_id,animal_id,horse_name,title,status,stage,came_how,came_from,intake_on,condition,foster_id,listing_id,fee_cents,adopted_on,next_check_on,check_done_at,created_at",
  foster: "id,owner_id,farm_id,name,phone,email,city,state,spaces,notes,status",
  note: "id,owner_id,on_date,kind,body,cost_cents",
  agreement: "id,owner_id,case_id,adopter_id,horse_name,fee_cents,terms,answer,answered_at,typed_name,taken_back_at,created_at",
  retiree: "id,owner_id,farm_id,animal_id,horse_name,place_name,place_contact,month_cents,next_board_on,started_on,last_visit_on,notes,status",
  ask: "id,needs,state,horses,story,status,created_at",
  program: "id,name,needs,states,what_it_does,how_to_ask,url,source_url,checked_on,active",
} as const;
