import { expect, test, type Page } from "@playwright/test";
import { sql } from "./helpers";
import { asTeen, looksRight, newMember, newPro, type Pro } from "./directory-seed";

// HorsePages: the list of my pages, a short address that opens the real page, the old one too, and finding a page by name.
test.describe.configure({ mode: "serial" });
let pro: Pro, member: Awaited<ReturnType<typeof newMember>>, tag: string;
test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  pro = await newPro(browser, "pages"); member = await newMember(browser, "visitor");
  tag = pro.userId.slice(0, 8);
});

test("a business picks a short address, and it opens the page for somebody else", async () => {
  const p = pro.page;
  await p.goto("/directory");
  await p.getByRole("main").getByRole("link", { name: "My pages", exact: true }).click();
  await expect(p).toHaveURL(/\/pages$/);
  const card = p.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: pro.name });
  await card.getByText("Pick a short address").click();
  await card.getByLabel(/^Address after \/p\//).fill("ab!");
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByRole("alert")).toContainText("Use 3 to 60 letters");
  await card.getByLabel(/^Address after \/p\//).fill(`Sample Hoof ${tag}`);
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByText(`/p/sample-hoof-${tag}`, { exact: true })).toBeVisible();
  await card.getByText("Code to scan").click();
  await expect(card.getByRole("img", { name: `Code that opens ${pro.name}` })).toBeVisible();
  await looksRight(p, "my-pages");
  await member.page.goto(`/p/sample-hoof-${tag}`);
  await expect(member.page).toHaveURL(new RegExp(`/profiles/${pro.slug}`));
});

test("after a change the old address still opens the page", async () => {
  const p = pro.page;
  await p.goto("/pages");
  const card = p.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: pro.name });
  await card.getByText("Change the short address").click();
  await card.getByLabel(/^Address after \/p\//).fill(`hoof-two-${tag}`);
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByText(`Also opens this page: /p/sample-hoof-${tag}`)).toBeVisible();
  for (const a of [`sample-hoof-${tag}`, `hoof-two-${tag}`]) {
    await member.page.goto(`/p/${a}`);
    await expect(member.page).toHaveURL(new RegExp(`/profiles/${pro.slug}`));
  }
});

test("a horse gets an address, and members find pages by name", async () => {
  const p = member.page;
  await p.goto("/pages");
  const card = p.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: member.horse });
  await card.getByText("Pick a short address").click();
  await card.getByLabel(/^Address after \/h\//).fill(`sample-bay-${tag}`);
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByText(`/h/sample-bay-${tag}`, { exact: true })).toBeVisible();
  await p.goto(`/h/sample-bay-${tag}`);
  const [{ id }] = await sql<{ id: string }>(`select id from horsegpt.animals where owner_id = $1`, [member.userId]);
  await expect(p).toHaveURL(new RegExp(`/horses/a-${id}`));
  await p.goto("/pages");
  await p.getByLabel("Find anybody’s page").fill(pro.name);
  await p.getByRole("button", { name: "Find" }).click();
  await expect(p.getByRole("list", { name: "Pages found" }).getByRole("link", { name: pro.name })).toHaveAttribute("href", `/profiles/${pro.slug}`);
  await expect(p.getByRole("list", { name: "Pages found" }).getByText("Business", { exact: true })).toBeVisible();
  await looksRight(p, "found-pages");
  const nobody = `nobody-${tag.replace(/\d/g, (d) => "ghijklmnop"[Number(d)])}`; // seven digits read as a phone number, which is never kept
  await p.goto(`/pages?q=${nobody}`);
  await expect(p.getByText("No page by that name")).toBeVisible();
  await expect.poll(async () => (await sql(`select 1 from horsegpt.empty_searches where words = $1`, [nobody])).length, "staff see the search that found nothing").toBe(1);
  const visitor = await (await p.context().browser()!.newContext()).newPage();
  await visitor.goto(`/h/sample-bay-${tag}`);
  await expect(visitor, "a visitor is asked to sign in, and comes back to the page").toHaveURL(new RegExp(`/sign-in\\?next=.*sample-bay-${tag}`));
});

/** Opens the address box of one of my pages and sends these words. */
async function pick(p: Page, name: string, words: string) {
  await p.goto("/pages");
  const card = p.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: name });
  await card.getByText(/^(Pick a|Change the) short address$/).click();
  await card.getByLabel(/^Address after/).fill(words);
  await card.getByRole("button", { name: "Save address" }).click();
  return card;
}

test("a team page's address opens for its admin and staff, and a private horse's for its vet", async ({ browser }) => {
  test.setTimeout(150_000);
  const [team, boss, vet] = [await newPro(browser, "team"), await newMember(browser, "boss"), await newMember(browser, "vet")], t = team.userId.slice(0, 8);
  await sql(`insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active'), ($1, $3, 'staff', 'active')`, [team.pageId, boss.userId, vet.userId]);
  await sql(`update horsegpt.profiles set audience = 'team' where id = $1`, [team.pageId]);
  await expect((await pick(boss.page, team.name, `team-${t}`)).getByRole("status").first()).toContainText("Saved");
  for (const who of [team.page, boss.page, vet.page]) {
    await who.goto(`/p/team-${t}`);
    await expect(who).toHaveURL(new RegExp(`/profiles/${team.slug}`));
    await expect(who.getByRole("heading", { name: team.name }).first()).toBeVisible();
  }
  await member.page.goto(`/p/team-${t}`);
  await expect(member.page.getByText("Page not found")).toBeVisible();
  const [{ id }] = await sql<{ id: string }>(`update horsegpt.animals set audience = 'owner' where owner_id = $1 returning id`, [boss.userId]);
  await sql(`insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'vet')`, [id, vet.userId]);
  await expect((await pick(boss.page, boss.horse, `stall-${t}`)).getByRole("status").first()).toContainText("Saved");
  await vet.page.goto(`/h/stall-${t}`);
  await expect(vet.page).toHaveURL(new RegExp(`/horses/a-${id}`));
  await expect(vet.page.getByRole("heading", { name: boss.horse }).first()).toBeVisible();
  await member.page.goto(`/h/stall-${t}`);
  await expect(member.page.getByText("Page not found")).toBeVisible();
});

test("a teen gets no address box on a horse, a farm or a business", async ({ browser }) => {
  const teen = await newMember(browser, "teen"), t = teen.userId.slice(0, 8);
  await asTeen(teen.userId);
  for (const kind of ["farm", "business"]) await sql(`insert into horsegpt.profiles (owner_id, kind, name, slug, visibility) values ($1, $2, $3, $4, 'members')`, [teen.userId, kind, `Jane Sample ${kind}`, `sample-${kind}-${t}`]);
  await teen.page.goto("/pages");
  const cards = teen.page.getByRole("list", { name: "Pages I run" }).getByRole("listitem");
  for (const name of [teen.horse, "Jane Sample farm", "Jane Sample business"]) await expect(cards.filter({ hasText: name })).toBeVisible();
  await expect(cards.getByText("Code to scan").first()).toBeVisible();
  await expect(cards.getByText(/short address/)).toHaveCount(0);
  await looksRight(teen.page, "teen-pages");
});

test("rude and staff-like words are refused, accents come off, and no signal keeps what was typed", async () => {
  const p = pro.page;
  for (const bad of ["horsegpt-support", "sh1t-farm"]) await expect((await pick(p, pro.name, bad)).getByRole("alert")).toContainText("isn't allowed, or sounds like HorseGPT staff");
  await expect((await pick(p, pro.name, `Rancho Peña ${tag}`)).getByText(`/p/rancho-pena-${tag}`, { exact: true })).toBeVisible();
  await member.page.goto(`/p/${encodeURIComponent(`rancho-peña-${tag}`)}`);
  await expect(member.page).toHaveURL(new RegExp(`/profiles/${pro.slug}`));
  await p.goto("/pages");
  const card = p.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: pro.name });
  await card.getByText("Change the short address").click();
  await card.getByLabel(/^Address after/).fill(`later-${tag}`);
  for (const [cut, back] of [[() => p.context().setOffline(true), () => p.context().setOffline(false)],
    [() => p.route("**/pages", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500, body: "x" }) : r.continue())), () => p.unroute("**/pages")]]) {
    await cut();
    await card.getByRole("button", { name: "Save address" }).click();
    await expect(card.getByRole("alert")).toContainText("Check your signal and try again");
    await expect(card.getByLabel(/^Address after/)).toHaveValue(`later-${tag}`);
    await back();
  }
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByText(`/p/later-${tag}`, { exact: true })).toBeVisible();
  await card.getByText("Code to scan").click();
  const [file] = await Promise.all([p.waitForEvent("download"), card.getByRole("button", { name: "Download picture (PNG)" }).click()]);
  expect(file.suggestedFilename()).toBe(`later-${tag}-code.png`);
});

test("staff take an address away, and it opens nothing", async ({ browser }) => {
  const staff = await newMember(browser, "staff"), p = staff.page;
  await sql(`insert into horsegpt.admins (user_id) values ($1)`, [staff.userId]);
  try {
    await p.goto("/admin/claims");
    await p.getByLabel("The address or link").fill(`https://horsegpt.com/p/later-${tag}`);
    await p.locator("#address-remove-form-reason").fill("Sample reason: it is rude.");
    await p.getByRole("button", { name: "Take it away" }).click();
    await p.getByRole("button", { name: "Tap again to take it away" }).click();
    await expect(p.getByText(`Taken away: /p/later-${tag}`)).toBeVisible();
    await looksRight(p, "take-address-away");
  } finally { await sql(`delete from horsegpt.admins where user_id = $1`, [staff.userId]); }
  await member.page.goto(`/p/later-${tag}`);
  await expect(member.page.getByText("Page not found")).toBeVisible();
  await expect((await pick(pro.page, pro.name, `later-${tag}`)).getByRole("alert")).toContainText("Somebody already has that address");
});

test("in Spanish the list, the address box and a refusal are all in Spanish", async () => {
  const p = pro.page;
  await p.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(p.url()).origin }]);
  await p.goto("/pages");
  await expect(p.getByRole("heading", { name: "Mis páginas" })).toBeVisible();
  const card = p.getByRole("listitem").filter({ hasText: pro.name });
  await card.getByText(/dirección corta$/).click();
  await card.getByRole("textbox").fill("ab!");
  await card.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(card.getByRole("alert")).toContainText("Usa de 3 a 60 letras");
  await card.getByRole("textbox").fill(`hoof-tres-${tag}`);
  await card.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(card.getByRole("status")).toContainText("La nueva dirección aparece arriba");
  await expect(card.getByText(`/p/hoof-tres-${tag}`, { exact: true })).toBeVisible();
  await looksRight(p, "my-pages-spanish");
});
