import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { PersonContact } from "../domain/person-contact";

/** People on this horse with no account, and how to reach them. Empty for anyone who can't change the horse. */
export const loadPersonContacts = async (animalId: string): Promise<Loaded<PersonContact>> =>
  loadRows<PersonContact>((await supabaseServer()).rpc("horse_person_contacts", { p_animal: animalId }));
