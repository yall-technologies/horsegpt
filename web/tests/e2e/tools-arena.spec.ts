import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Arena and course designer, and the dressage practice tests' link into it. Real clicks, then the database row.

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/); // a save swaps the page title for a moment
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
type El = { id: string; type: string; x: number; y: number };
type Row = { id: string; name: string; kind: string; unit: string; elements: El[] };
async function rows(email: string) {
  return sql<Row>("select a.id, a.name, a.kind, a.unit, a.elements from horsegpt.arena_layouts a join auth.users u on u.id = a.user_id where u.email = $1 order by a.created_at", [email]);
}
const at = async (email: string, el: string) => (await rows(email))[0].elements.find((e) => e.id === el)!;
const EDITOR = /\/arena\/[0-9a-f-]{36}$/;
async function start(page: Page, template: RegExp) {
  await page.goto("/arena");
  await page.getByRole("button", { name: template }).click();
  await expect(page).toHaveURL(EDITOR);
}
async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
}

test("move, undo, redo, add, reorder and save a barrel pattern", async ({ page }) => {
  const email = await signUpMember(page, "arena-edit");
  await page.goto("/arena");
  for (const t of ["Cloverleaf barrels", "Pole bending", "Jump course", "Dressage 20 × 40 m", "Dressage 20 × 60 m", "Blank arena"]) {
    await expect(page.getByRole("button", { name: t })).toBeVisible();
  }
  await checkA11y(page, "arena-list-empty");
  await start(page, /Cloverleaf barrels/);
  await expect(page.getByText("Meets the minimum distances we check.")).toBeVisible();
  // NBHA asks for more room behind the third barrel than the standard pattern leaves.
  await page.getByLabel("Check distances for").selectOption("nbha");
  await expect(page.getByText("Barrel 3 is 25.1 ft from the back fence. Leave at least 30 ft.")).toBeVisible();
  await page.getByLabel("Check distances for").selectOption("wpra");
  // Only the items hold a finger: the rest of the drawing still scrolls the page.
  await expect(page.getByRole("group", { name: /^Arena 150 by 250/ })).toHaveCSS("touch-action", "auto");

  const third = page.getByRole("button", { name: /^Barrel 3,/ });
  await third.focus();
  await page.keyboard.press("Shift+ArrowUp");
  await expect(third).toHaveAccessibleName(/15\.1 ft down/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(third).toHaveAccessibleName(/25\.1 ft down/);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(third).toHaveAccessibleName(/15\.1 ft down/);
  await third.focus();
  await page.keyboard.press("Control+z");
  await expect(third).toHaveAccessibleName(/25\.1 ft down/);
  await page.keyboard.press("Control+Shift+Z");
  await expect(third).toHaveAccessibleName(/15\.1 ft down/);
  await expect(page.getByText("is 15.1 ft from the back fence")).toBeVisible();

  await page.getByRole("button", { name: "Letter", exact: true }).click();
  await page.getByRole("button", { name: "Cone", exact: true }).click();
  await page.getByRole("button", { name: "Move Cone 4 earlier" }).click();
  await expect(page.getByRole("button", { name: /Move Letter/ })).toHaveCount(0);
  await checkA11y(page, "arena-editor");
  await shot(page, "arena-editor");
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/^Saved "Cloverleaf barrel pattern"/)).toBeVisible();
  const [row] = await rows(email);
  expect((await at(email, "b3")).y).toBeCloseTo(15.1, 1);
  expect(row.elements.filter((e) => e.type !== "letter").map((e) => e.type)).toEqual(["start", "barrel", "barrel", "cone", "barrel"]);
  expect(row.elements.filter((e) => e.type === "letter")).toHaveLength(1);
});

test("drag a barrel with the mouse; one undo takes the whole drag back", async ({ page }) => {
  const email = await signUpMember(page, "arena-drag");
  await start(page, /Cloverleaf barrels/);
  const first = page.getByRole("button", { name: /^Barrel 1,/ });
  const before = await first.getAttribute("aria-label");
  await first.scrollIntoViewIfNeeded();
  const box = (await first.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(43);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 + 20, { steps: 6 });
  await page.mouse.up();
  await expect(first).not.toHaveAttribute("aria-label", before!);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(first).toHaveAttribute("aria-label", before!);
  await page.getByRole("button", { name: "Redo" }).click();
  await save(page);
  expect((await at(email, "b1")).x).toBeLessThan(120);
});

test("a copy changed somewhere else is not written over without asking", async ({ page }) => {
  const email = await signUpMember(page, "arena-conflict");
  await start(page, /Pole bending/);
  const [{ id }] = await rows(email);
  await sql("update horsegpt.arena_layouts set name = 'From the other phone' where id = $1", [id]);
  await page.getByLabel("Name", { exact: true }).fill("From this phone");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/changed on another device/)).toBeVisible();
  expect((await rows(email))[0].name).toBe("From the other phone");
  await checkA11y(page, "arena-conflict");
  await shot(page, "arena-conflict");
  await page.getByRole("button", { name: "Save mine over it" }).click();
  await page.getByRole("button", { name: "Tap again to save over it" }).click();
  await expect(page.getByText(/^Saved "From this phone"/)).toBeVisible();
  expect((await rows(email))[0].name).toBe("From this phone");
});

test("rename, copy and delete from the list", async ({ page }) => {
  const email = await signUpMember(page, "arena-list");
  await start(page, /Jump course/);
  await page.goto("/arena");
  await page.getByRole("button", { name: "Rename Jump course" }).click();
  await page.getByLabel("New name").fill("Show course");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Show course", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Copy Show course" }).click();
  await expect(page.getByRole("link", { name: "Show course copy" })).toBeVisible();
  expect((await rows(email)).map((r) => r.name)).toEqual(["Show course", "Show course copy"]);
  await checkA11y(page, "arena-list");
  await shot(page, "arena-list");
  await page.getByRole("button", { name: "Delete Show course copy" }).click();
  expect(await rows(email)).toHaveLength(2);
  await page.getByRole("button", { name: "Tap again to delete Show course copy" }).click();
  await expect(page.getByRole("link", { name: "Show course copy" })).toHaveCount(0);
  // It leaves the list only once it is really deleted, so there is nothing to wait for.
  expect(await rows(email)).toHaveLength(1);
});

test("at the layout limit the templates are off and the page says why", async ({ page }) => {
  const email = await signUpMember(page, "arena-limit");
  await sql("insert into horsegpt.arena_layouts (user_id, name, width, length) select u.id, 'Layout ' || n, 100, 100 from auth.users u, generate_series(1, 200) n where u.email = $1", [email]);
  await page.goto("/arena");
  await expect(page.getByText("You have as many layouts as you can keep.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Blank arena" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Copy Layout 1", exact: true })).toBeDisabled();
  expect(await rows(email)).toHaveLength(200);
});

test("a dressage test opens its arena in the designer, and letters stay out of the printed distances", async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).speechSynthesis; });
  const email = await signUpMember(page, "arena-dressage");
  await page.goto("/tools/dressage/intro-walk-trot");
  await expect(page.getByText("This is our own practice test, not an official one.")).toBeVisible();
  await page.getByRole("tab", { name: "Read out" }).click();
  await expect(page.getByText(/This browser can.t read aloud/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Start reading" })).toBeDisabled();
  await page.getByRole("button", { name: "Next movement" }).click();
  await expect(page.getByTestId("dressage-current")).toContainText("Movement 2 of 10");
  await checkA11y(page, "dressage-no-voice");
  await shot(page, "dressage-no-voice");
  await page.getByRole("button", { name: "Draw this arena in the designer" }).click();
  await expect(page).toHaveURL(EDITOR);
  const [row] = await rows(email);
  expect([row.kind, row.unit]).toEqual(["custom", "m"]);
  expect(row.elements.every((e) => e.type === "letter")).toBe(true);
  await expect(page.getByText("Nothing in the course yet.")).toBeVisible();
  await page.getByRole("link", { name: "Print" }).click();
  await expect(page.getByRole("table", { name: /Distances and strides/ })).toContainText("Fewer than two items");
  await checkA11y(page, "arena-print");
  await shot(page, "arena-print");
});

test("a practice test shows its drawing while you learn it, on a phone and a laptop", async ({ page }) => {
  await signUpMember(page, "tools-dressage");
  await page.goto("/tools/dressage/intro-walk-trot");
  await expect(page.getByTestId("dressage-arena")).toBeVisible();
  await page.getByRole("button", { name: /Circle left 20 metres/ }).click();
  await expect(page.getByTestId("dressage-arena")).toHaveAttribute("aria-label", /Movement 4: A, Circle left 20 metres/);
});
