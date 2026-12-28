// A made-up barn for the barn manager's click-through tests: the signed-in sample member owns it, one person works there and one
// boards a horse. Everything else (areas, tools, orders, chores) is added on the screens by the tests themselves.
import { sql } from "../e2e/helpers";
import { seedTestMember, SEED_MEMBER } from "./seed";

export const HAND = { ...SEED_MEMBER, email: "barn.hand@example.test", first: "Jamie", last: "Hand", horse: "SAMPLE HAND HORSE", barnName: "Biscuit" };
export const BOARDER = { ...SEED_MEMBER, email: "barn.boarder@example.test", first: "Robin", last: "Boarder", horse: "SAMPLE BOARDED HORSE", barnName: "Clover" };
export type SampleBarn = { barn: string; name: string; owner: string; hand: string; boarder: string; clover: string };

const id = async (text: string, params: unknown[]) => (await sql<{ id: string }>(text, params))[0]!.id;

export async function seedBarn(name: string): Promise<SampleBarn> {
  const { userId: owner } = await seedTestMember();
  const { userId: hand } = await seedTestMember(HAND);
  const { userId: boarder, horseId: clover } = await seedTestMember(BOARDER);
  const barn = await id("insert into horsegpt.profiles (kind, slug, name, visibility, owner_id) values ('farm', 'sample-' || substr(md5(random()::text), 1, 10), $1, 'private', $2) returning id", [name, owner]);
  await sql("update horsegpt.barn_horses set ended_on = current_date where animal_id = $1 and ended_on is null", [clover]);
  await sql("insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_edit, all_horses, accepted_at) values ($1, $2, 'staff', true, false, true, now()), ($1, $3, 'client', false, false, false, now())", [barn, hand, boarder]);
  for (const [horse, sex] of [["Pepper", "mare"], ["Ace", "gelding"]])
    await sql("insert into horsegpt.animals (owner_id, name, barn_name, farm_id, sex, visibility) values ($1, $2, $3, $4, $5, 'private')", [owner, `SAMPLE ${horse!.toUpperCase()}`, horse, barn, sex]);
  await sql("insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id, billpayer_user_id, added_by) values ($1, $2, $3, $3, $4)", [barn, clover, boarder, owner]);
  return { barn, name, owner, hand, boarder, clover };
}
