import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER } from "./flows/member";
import { sql } from "./helpers";

// A show gate with no signal: riders are still checked in, nothing is lost on a reload, and all of it goes in when signal is back.
test("the gate checks riders in without signal and sends them once when signal returns", async ({ page, context }, info) => {
  await signInAsMember(page);
  const [me] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const slug = `gate-${info.project.name}-${Date.now()}`;
  const ev = { id: randomUUID() };
  // The show is made as this member, because the database lets only an approved producer open one.
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status, reviewed_at)
      select '${me.id}', 'Sample Producer', 'approved', now() where not exists (select 1 from horsegpt.producer_applications where user_id = '${me.id}' and status = 'approved');
    select set_config('request.jwt.claims', '{"sub":"${me.id}","role":"authenticated"}', false);
    insert into horsegpt.events (id, owner_id, name, slug, starts_on, kind, status) values ('${ev.id}', '${me.id}', '${slug}', '${slug}', current_date + 1, 'show', 'published');
    insert into horsegpt.classes (event_id, name, status) values ('${ev.id}', 'Open', 'open');
    insert into horsegpt.entries (event_id, class_id, rider_name, horse_name, back_number, status)
      select '${ev.id}', c.id, 'Rider Gate', x.horse, x.back, 'entered' from horsegpt.classes c, (values ('Horse One', '12'), ('Horse Two', '13')) x (horse, back) where c.event_id = '${ev.id}'`);
  const inNow = async () => (await sql<{ back_number: string }>("select back_number from horsegpt.entries where event_id = $1 and status = 'checked_in' order by 1", [ev.id])).map((r) => r.back_number);
  await page.goto(`/producer/events/${ev.id}/checkin`);
  const box = page.getByLabel("Back number or entry code");
  const check = async (code: string) => { await box.fill(code); await page.getByRole("button", { name: "Check in" }).click(); };
  const waiting = page.getByRole("region", { name: "Waiting to send" });
  await expect(box).toBeEnabled();

  await context.setOffline(true);
  await check("12");
  await expect(page.getByRole("status").filter({ hasText: "Rider Gate on Horse One." })).toContainText("Saved on this phone");
  await check("12");
  await check("13");
  await check("77");
  await expect(waiting).toContainText("Waiting to send: 3");
  expect(await inNow()).toEqual([]);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/gate-${info.project.name}.png`, fullPage: true });

  await context.setOffline(false);
  await expect.poll(inNow, { timeout: 30_000 }).toEqual(["12", "13"]);
  await expect(waiting).toContainText("Waiting to send: 1");
  await expect(waiting.getByRole("alert")).toContainText('No entry with back number or code "77"');
  await page.reload();
  await expect(waiting).toContainText("Number 77");
  page.once("dialog", (d) => void d.accept());
  await waiting.getByRole("button", { name: "Take off the list" }).click();
  await expect(waiting).toBeHidden();
});
