// The columns each BarnPets screen reads. The database's access rules decide which rows come back.
export type Pet = {
  id: string; owner_id: string; farm_id: string | null; name: string | null; pet_kind: string; breed: string | null; sex: string | null; born_on: string | null; color: string | null; about: string | null;
  photo_path: string | null; visibility: string; status: string; passed_on: string | null; lost_at: string | null; lost_place: string | null; lost_state: string | null; lost_note: string | null; found_at: string | null;
};
export type Private = { id: string; pet_id: string; chip_number: string | null; vet_name: string | null; vet_phone: string | null; feed_notes: string | null; habits: string | null; emergency: string | null; insurance: string | null };
export type Care = {
  id: string; pet_id: string; kind: string; title: string; done_on: string | null; next_due_on: string | null; every_days: number | null; dose: string | null; weight_lb: number | null; clinic: string | null;
  notes: string | null; closed_at: string | null; logged_by: string | null;
};
export type Sit = { id: string; owner_id: string; sitter_id: string; pet_ids: string[]; starts_on: string; ends_on: string; house_notes: string | null; reach_me: string | null; stopped_at: string | null };
/** A sit that hasn't started, as its sitter sees it: the days only. */
export type SitAhead = Pick<Sit, "id" | "owner_id" | "sitter_id" | "pet_ids" | "starts_on" | "ends_on">;
/** Who to tell about a lost pet: its owner, or the owner's linked parent. */
export type LostContact = { user_id: string; is_parent: boolean };
export const COLS = {
  pet: "id,owner_id,farm_id,name,pet_kind,breed,sex,born_on,color,about,photo_path,visibility,status,passed_on,lost_at,lost_place,lost_state,lost_note,found_at",
  private: "id,pet_id,chip_number,vet_name,vet_phone,feed_notes,habits,emergency,insurance",
  care: "id,pet_id,kind,title,done_on,next_due_on,every_days,dose,weight_lb,clinic,notes,closed_at,logged_by",
  sit: "id,owner_id,sitter_id,pet_ids,starts_on,ends_on,house_notes,reach_me,stopped_at",
} as const;
