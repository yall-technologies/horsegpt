// Everything one member can sell by card, for the seller tests.
import { randomUUID } from "node:crypto";
import { call, one, q } from "./market-helpers.mjs";

/** A card ticket at their event, a paid course, a paid video, a monthly membership and a fundraiser of their page. */
export async function sells(owner) {
  await q("insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')", [owner]);
  const [{ id: event }] = await call(owner, "insert into horsegpt.events (name, slug, starts_on, status) values ('Sample Show', $1, current_date + 3, 'published') returning id", [`sample-${randomUUID()}`]);
  const ticket = (await one("insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale) values ($1, 'Day pass', 1500, 'stripe') returning id", [event])).id;
  const course = (await one("insert into horsegpt.learn_courses (title, slug, author_id, status) values ('Sample course', $1, $2, 'published') returning id", [`sample-${randomUUID()}`, owner])).id;
  const video = (await one("insert into horsegpt.learn_videos (title, provider, video_key, author_id, status) values ('Sample video', 'youtube', 'abcdefghijk', $1, 'published') returning id", [owner])).id;
  await q("insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access, price_cents) values ('course', $1, $3, 'paid', 1500), ('video', $2, $3, 'paid', 500)", [course, video, owner]);
  await q("insert into horsegpt.learn_creator_plans (creator_id, monthly_cents) values ($1, 900)", [owner]);
  const page = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Barn', $2) returning id", [owner, `sample-${randomUUID()}`])).id;
  const gift = (await one("insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents) values ($1, $2, 'Sample hay fund', 'Hay for the winter.', 100000) returning id", [page, owner])).id;
  return { ticket, course, video, creator: owner, gift };
}
