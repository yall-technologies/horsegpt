// Whoever must say yes gets an alert, the asker hears the answer, and people added by email are asked once they join.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, count, member, one, rows } from "./harness/wave4-helpers.mjs";

const alerts = async (user, kind) => { await asOwner(); return rows(`select title, link from horsegpt.notifications where user_id = $1 and kind = $2`, [user, kind]); };
const horse = async (owner, name = "Sample Dun") => { await as("authenticated", owner); return (await one(`insert into horsegpt.animals (owner_id, name) values ($1, $2) returning id`, [owner, name])).id; };
const business = async (owner) => {
  await asOwner();
  return (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug, claim_status) values ($1, 'business', 'Sample Feed', 'sample-feed-' || substr(gen_random_uuid()::text, 1, 8), 'claimed') returning id`, [owner])).id;
};

await check("adding a member to a horse alerts them, and the owner hears the answer", async () => {
  const [owner, rider] = [await member(), await member()];
  const h = await horse(owner);
  const tie = (await one(`select horsegpt.tie_add($1, 'rider', $2) id`, [h, rider])).id;
  const asked = await alerts(rider, "tie_invite");
  assert(asked.length === 1 && asked[0].link === "/needs-you" && asked[0].title.includes("Sample Dun"), JSON.stringify(asked));
  assert((await alerts(owner, "tie_answer")).length === 0, "no answer yet");
  await as("authenticated", rider);
  await db.query(`select horsegpt.tie_respond($1, true)`, [tie]);
  assert((await alerts(owner, "tie_answer"))[0]?.title.startsWith("Accepted"), "owner told");
});

await check("handing a horse over alerts the buyer, and a no reaches the seller", async () => {
  const [seller, buyer] = [await member(), await member()];
  const h = await horse(seller);
  const t = (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [h, buyer])).id;
  assert((await alerts(buyer, "transfer_offer")).length === 1, "buyer told");
  await as("authenticated", buyer);
  await db.query(`select horsegpt.animal_transfer_respond($1, false)`, [t]);
  assert((await alerts(seller, "transfer_answer"))[0]?.title.startsWith("Declined"), "seller told");
});

await check("a member's business link alerts the owner; only the owner can answer", async () => {
  const [owner, rider, other] = [await member(), await member(), await member()];
  const page = await business(owner);
  await as("authenticated", rider);
  const link = (await one(`select horsegpt.business_link_add($1, 'trains_with') id`, [page])).id;
  await db.query(`select horsegpt.business_link_add($1, 'trains_with')`, [page]);
  assert((await alerts(owner, "business_link")).length === 1, "one alert, not one per tap");
  await as("authenticated", other);
  assert(await count(`select count(*) n from horsegpt.business_links where id = $1`, [link]) === 0, "strangers don't see it");
  await mustFail(`select horsegpt.business_link_respond($1, true)`, [link], /HG_NOT_ALLOWED/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.business_link_respond($1, true)`, [link]);
  assert((await alerts(rider, "business_link_answer"))[0]?.title.includes("confirmed"), "rider told");
});

await check("someone added by email is asked only once their email is confirmed", async () => {
  const [owner, joined] = [await member(), await member()];
  const h = await horse(owner);
  await asOwner();
  const { email } = await one(`select email from auth.users where id = $1`, [joined]);
  await as("authenticated", owner);
  await db.query(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample Breeder', $2)`, [h, email]);
  await as("authenticated", joined);
  assert((await one(`select horsegpt.ties_claim_by_email() n`)).n === 0, "not before the email is confirmed");
  await asOwner();
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [joined]);
  await as("authenticated", joined);
  assert((await one(`select horsegpt.ties_claim_by_email() n`)).n === 1, "asked after");
  assert((await alerts(joined, "tie_invite")).length === 1, "and told");
});

await check("loads with no author send nothing", async () => {
  const [owner, rider] = [await member(), await member()];
  const h = await horse(owner);
  await asOwner();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, source) values ($1, $2, 'rider', 'view', 'pending', 'registry')`, [h, rider]);
  assert((await alerts(rider, "tie_invite")).length === 0, "quiet");
});

await finish();
