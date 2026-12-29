import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { looksRight, newMember, newPro, type Pro } from "./directory-seed";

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

test("in Spanish the list, the address box and a refusal are all in Spanish", async () => {
  const p = pro.page;
  await p.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(p.url()).origin }]);
  await p.goto("/pages");
  await expect(p.getByRole("heading", { name: "Mis páginas" })).toBeVisible();
  const card = p.getByRole("listitem").filter({ hasText: pro.name });
  await card.getByText("Cambiar la dirección corta").click();
  await card.getByRole("textbox").fill("ab!");
  await card.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(card.getByRole("alert")).toContainText("Usa de 3 a 60 letras");
  await card.getByRole("textbox").fill(`hoof-tres-${tag}`);
  await card.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(card.getByRole("status")).toContainText("La nueva dirección aparece arriba");
  await expect(card.getByText(`/p/hoof-tres-${tag}`, { exact: true })).toBeVisible();
  await looksRight(p, "my-pages-spanish");
});
