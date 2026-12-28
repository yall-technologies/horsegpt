import { expect, test } from "@playwright/test";
import { look, rpc, sendForm, shop } from "./business-seed";
import { pageAlert, sql } from "./helpers";
import { another } from "./social-seed";

// Each story walks several screens as two or three people.
test.setTimeout(120_000);

test("a day's work: set up, a horse, a stop, a visit, and the owner says yes to the record", async ({ page, browser }) => {
  const me = await shop(page, "vet"), owner = await another(browser, "horseowner");
  await owner.page.setViewportSize(page.viewportSize()!);
  await page.goto(`/pro/setup?page=${me.pageId}`);
  await page.getByLabel("Your kind of work").selectOption("vet");
  await page.getByLabel("License number").fill("SAMPLE-1");
  await sendForm(page, "Set up my office", /Saved|Set up|ready/i);
  await look(page, "pro-setup");
  await page.goto(`/pro/horses?page=${me.pageId}`);
  await page.getByLabel("Horse's name").fill("Sample Biscuit");
  await page.getByLabel("Where it lives").fill("North barn");
  await page.getByLabel("Days between visits").fill("42");
  await sendForm(page, "Add this horse", /Added|Saved/i);
  await look(page, "pro-horses");
  await page.goto(`/pro?page=${me.pageId}`);
  await page.getByText("Add a stop", { exact: true }).click();
  await page.getByLabel("Sample Biscuit").check();
  await page.getByLabel("Time").fill("08:30");
  await sendForm(page, "Add the stop", /Added|Saved/i);
  await page.getByRole("button", { name: "I’m here" }).click();
  await expect(page.getByText("Started").first()).toBeVisible();
  await look(page, "pro-day");
  await page.getByRole("link", { name: /Write the visit/ }).first().click();
  await page.locator('textarea[name="found"]').fill("Sound at the trot.");
  await page.locator('textarea[name="plan"]').fill("Recheck in six weeks.");
  await page.getByLabel("Price in dollars").fill("90");
  await look(page, "pro-visit-form");
  await page.getByRole("button", { name: "Finish the visit" }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.pro_visits where page_id = $1 and status = 'finished'", [me.pageId])).length).toBe(1);

  const [horse] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Biscuit') returning id", [owner.id]);
  const [visit] = await sql<{ id: string }>("update horsegpt.pro_horses h set animal_id = $2 from horsegpt.pro_visits v where v.pro_horse_id = h.id and h.page_id = $1 returning v.id", [me.pageId, horse.id]);
  await page.goto(`/pro/visit?page=${me.pageId}&visit=${visit.id}`);
  await sendForm(page, "Send to the owner", /asked|yes/i);
  await look(page, "pro-visit-sent");
  await owner.page.goto("/pro/records");
  await expect(owner.page.getByText("Sound at the trot.")).toBeVisible();
  await look(owner.page, "pro-records");
  await owner.page.getByRole("button", { name: /^Yes, add/ }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.pro_visits where id = $1 and sent = 'yes'", [visit.id])).length).toBe(1);
  await page.goto(`/print/pro/visit/${visit.id}`);
  await expect(page.getByText("Sound at the trot.")).toBeVisible();
  await look(page, "pro-visit-print");
  await owner.page.goto(`/print/pro/visit/${visit.id}`);
  await expect(owner.page.getByText("SAMPLE-1")).toHaveCount(0);
  await owner.close();
});

test("a stop marked done with no signal waits on the phone and is sent when the signal is back", async ({ page, context }) => {
  const me = await shop(page, "offline");
  await rpc(me.id, `horsegpt.pro_desk_save('${me.pageId}', 'farrier', null, null)`);
  const horse = await rpc(me.id, `horsegpt.pro_horse_save('${me.pageId}', null, '{"name":"Sample Dot"}')`);
  await sql("insert into horsegpt.pro_stops (page_id, day, minutes, horse_ids) values ($1, (now() at time zone 'America/Chicago')::date, 45, array[$2::uuid])", [me.pageId, horse]);
  await page.goto(`/pro?page=${me.pageId}`);
  await expect(page.getByRole("button", { name: "Done", exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText(/waiting for signal/i).first()).toBeVisible();
  expect((await sql("select 1 from horsegpt.pro_stops where page_id = $1 and status = 'done'", [me.pageId])).length).toBe(0);
  await context.setOffline(false);
  await expect.poll(async () => (await sql("select 1 from horsegpt.pro_stops where page_id = $1 and status = 'done'", [me.pageId])).length, { timeout: 20_000 }).toBe(1);
});

test("stock: a controlled drug needs a horse and a witness, and can't go below zero", async ({ page }) => {
  const me = await shop(page, "stock");
  await rpc(me.id, `horsegpt.pro_desk_save('${me.pageId}', 'vet', null, null)`);
  await rpc(me.id, `horsegpt.pro_horse_save('${me.pageId}', null, '{"name":"Sample Dot"}')`);
  await page.goto(`/pro/stock?page=${me.pageId}`);
  await page.getByLabel("What it is").fill("Sample sedative");
  await page.getByLabel("Counted in").fill("ml");
  await page.getByLabel("This is a controlled drug").check();
  await sendForm(page, "Add it", /Added|Saved/i);
  await look(page, "pro-stock");
  const [item] = await sql<{ id: string }>("select id from horsegpt.pro_stock where page_id = $1", [me.pageId]);
  await page.reload();
  await page.getByText("Count Sample sedative in or out").click();
  const move = async (why: string, qty: string) => { await page.getByLabel("What happened").selectOption(why); await page.getByLabel(/How many/).fill(qty); await page.getByRole("button", { name: "Write it down" }).click(); };
  await move("got", "10");
  await expect(page.getByText("10 ml").first()).toBeVisible();
  await move("used", "1");
  await expect(pageAlert(page).first()).toContainText("Pick the horse");
  await page.locator('select[name="horse"]').selectOption({ label: "Sample Dot" });
  await move("used", "50");
  await expect(pageAlert(page).first()).toContainText("isn't that much");
  await move("wasted", "1");
  await expect(pageAlert(page).first()).toContainText("person who watched");
  await page.goto(`/pro/stock/${item.id}`);
  await expect(page.getByText(/Took in: added 10 ml/)).toBeVisible();
  await look(page, "pro-stock-log");
  await page.goto(`/pro/papers?page=${me.pageId}`);
  await page.getByText("Record a paper", { exact: true }).click();
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Sample Dot" });
  await page.getByLabel("Number on the paper").fill("S-100");
  await page.getByLabel("Day issued").fill("2026-12-01");
  await sendForm(page, "Save this paper", /Saved/i);
  await look(page, "pro-papers");
});

test("a recount that matches is a line in the log, and a long log says what it shows and downloads whole", async ({ page }) => {
  const me = await shop(page, "recount");
  await rpc(me.id, `horsegpt.pro_desk_save('${me.pageId}', 'vet', null, null)`);
  const item = await rpc(me.id, `horsegpt.pro_stock_save('${me.pageId}', null, '{"name":"Sample sedative","unit":"ml","controlled":true}')`);
  await rpc(me.id, `horsegpt.pro_stock_move('${item}', gen_random_uuid(), 'got', 10)`);
  await page.goto(`/pro/stock?page=${me.pageId}`);
  await page.getByText("Count Sample sedative in or out").click();
  await page.getByLabel("What happened").selectOption("counted");
  await page.getByLabel(/How many/).fill("10");
  await page.getByRole("textbox", { name: "Witness" }).last().fill("Sample Witness");
  await sendForm(page, "Write it down", "Written down. 10 on hand now.");
  await page.goto(`/pro/stock/${item}`);
  await expect(page.getByText("Recount: matched. 10 left.")).toBeVisible();
  await expect(page.getByText("Witness: Sample Witness")).toBeVisible();

  // More lines than one read of the database gives back.
  await sql("insert into horsegpt.pro_stock_moves (id, stock_id, page_id, item, why, qty, left_after, at, by_user) select gen_random_uuid(), m.stock_id, m.page_id, m.item, 'got', 1, 10, m.at - n * interval '1 minute', m.by_user from horsegpt.pro_stock_moves m, generate_series(1, 1200) n where m.stock_id = $1 and m.why = 'got'", [item]);
  await page.reload();
  await expect(page.getByText("These are the newest 500 lines. The spreadsheet has every line.")).toBeVisible();
  const file = await (await page.request.get(`/pro/stock/${item}/file`)).text();
  expect(file.trim().split("\n").filter((l) => l.includes("Sample sedative"))).toHaveLength(1202);
});

test("changing a stop keeps the person and the horses on it, also when that person was taken off the contact list", async ({ page }) => {
  const me = await shop(page, "keptstop");
  await rpc(me.id, `horsegpt.pro_desk_save('${me.pageId}', 'vet', null, null)`);
  const horse = await rpc(me.id, `horsegpt.pro_horse_save('${me.pageId}', null, '{"name":"Sample Dot"}')`);
  const person = await rpc(me.id, `horsegpt.crm_save('${me.pageId}', null, '{"name":"Sample Pat","phone":"5550100111"}')`);
  const [{ id: stop }] = await sql<{ id: string }>("select gen_random_uuid() id"), day = new Date().toISOString().slice(0, 10);
  await rpc(me.id, `horsegpt.pro_stop_save('${me.pageId}', '${stop}', $1)`, [JSON.stringify({ day, person_id: person, horse_ids: [horse], place: "Barn" })]);
  await rpc(me.id, `horsegpt.crm_drop('${person}')`);
  await page.goto(`/pro?page=${me.pageId}&day=${day}&stop=${stop}`);
  await expect(async () => { const box = page.getByLabel("Place", { exact: false }).first(); await box.fill("New barn"); await expect(box).toHaveValue("New barn", { timeout: 500 }); }).toPass();
  await page.getByRole("button", { name: "Save the stop" }).click();
  await expect.poll(async () => (await sql("select place, person_id, horse_ids from horsegpt.pro_stops where id = $1", [stop]))[0]).toEqual({ place: "New barn", person_id: person, horse_ids: [horse] });
});

test("a member taken off the contact list still has their name on their own card", async ({ page, browser }) => {
  const me = await shop(page, "offlist"), fan = await another(browser, "offlistfan");
  await sql("insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'profile', $2) on conflict do nothing", [fan.id, me.pageId]);
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.crm_people (page_id, member_id, hidden_at) values ($1, $2, now()) returning id", [me.pageId, fan.id]);
  const [{ name }] = await sql<{ name: string }>("select first_name name from horsegpt.accounts where user_id = $1", [fan.id]);
  await page.goto(`/crm/person/${id}`);
  await expect(page.locator("h1").first()).toContainText(name);
  await fan.close();
});
