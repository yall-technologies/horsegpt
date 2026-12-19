import { randomUUID } from "node:crypto";
import { sql } from "./helpers";

export type Seeded = { id: string; no: number; handle: string; email: string; name: string };

// A member made in the database (never signs in). Adult unless a birth date is given.
export async function seedMember(first: string, birthDate?: string): Promise<Seeded> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", ...(birthDate ? { is_18_plus: false, birth_date: birthDate } : { is_18_plus: true }) };
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  const [a] = await sql<{ member_no: string; public_handle: string }>(`select member_no, public_handle from horsegpt.accounts where user_id = $1`, [id]);
  return { id, no: Number(a.member_no), handle: a.public_handle, email, name: `${first} S.` };
}
