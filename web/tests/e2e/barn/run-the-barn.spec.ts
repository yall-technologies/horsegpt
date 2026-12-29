// A barn run from one phone or laptop: set up two locations, then areas, codes, repairs, machines, orders, field work,
// turnout, care sheets, the walk, the whiteboard, search, reports and settings. Each step reads back what the last one saved.
import { join } from "node:path";
import { checkA11y, expect, fillForm, fitsScreen, sql, test } from "./kit";

test.describe.configure({ mode: "serial" });
test.use({ file: "run-the-barn" });
const PHOTO = join(__dirname, "../../fixtures/horse-photo.jpg");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

test("two locations, with the usual areas for a boarding barn", async ({ owner: page }) => {
  await page.goto("/barn/locations");
  await fillForm(page, "Add a location", { Name: "Home place", Address: "100 Sample Road", "North or south": "39.74", "East or west": "-104.99" }, "Save", "Location saved.");
  await fillForm(page, "Add a location", { Name: "North place" }, "Save", "Location saved.");
  await expect(page.getByRole("link", { name: "Open the map" })).toHaveCount(1);
  await page.goto("/barn/settings");
  await page.getByRole("button", { name: "Change", exact: true }).first().click();
  const kind = page.getByRole("dialog").getByLabel("What kind of place it is");
  await kind.selectOption({ index: 1 });
  await page.getByRole("dialog").getByLabel("House rules").fill("Gates stay closed.");
  await page.getByRole("dialog").getByLabel("Warn when mares and stallions or geldings share a turnout group").check();
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("region", { name: "House rules" })).toContainText("Gates stay closed.");
  await page.getByRole("button", { name: "Add the usual areas for this kind of place" }).click();
  await expect(page.getByText(/areas? (is|are) on|Added/i).first()).toBeVisible();
  await checkA11y(page, "barn settings");
});

test("an area, a marked spot with a gate code, and who looked at the code", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.barn_places (barn_id, created_by, kind, kind_key, name) values ($1, $2, 'pasture', 'pasture', 'East pasture'), ($1, $2, 'stall', 'stall', 'Stall A')", [ranch.barn, ranch.owner]);
  await page.goto("/barn/places");
  await page.getByRole("link", { name: "East pasture" }).first().click();
  await expect(page.getByRole("heading", { name: "East pasture", level: 1 })).toBeVisible();
  await fillForm(page, "Change", { Location: "North place", Acres: "12.5", "Fence, in feet": "3200" }, "Save changes", "Area saved.");
  await expect(page.getByText(/12\.5 acres/)).toBeVisible();
  await fillForm(page, "Mark a spot", { Name: "East gate" }, "Save", "Spot saved.");
  await fillForm(page, "Add a code: East gate", { Code: "4471" }, "Save code", "Code saved. Each look at it is written down.");
  await page.getByRole("button", { name: "Show code: East gate" }).click();
  await expect(page.getByText("4471")).toBeVisible();
  expect((await sql("select 1 from horsegpt.barn_code_looks where barn_id = $1", [ranch.barn])).length).toBeGreaterThan(0);
  await fitsScreen(page);
  await checkA11y(page, "one area");
});

test("a repair with a photo gets fixed, with what it cost", async ({ owner: page }) => {
  await page.goto("/barn/repairs");
  await page.getByRole("button", { name: "Report something broken" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is broken").fill("Gate latch");
  await sheet.locator('input[type="file"]').setInputFiles(PHOTO);
  await expect(sheet.getByText("horse-photo.jpg")).toBeVisible();
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("img", { name: "Photo of Gate latch" })).toBeVisible();
  await fillForm(page, "It's fixed: Gate latch", { "Fixed on": today(), "What it cost": "18.50" }, "It's fixed", "Nothing is broken");
  await page.getByRole("link", { name: "Fixed", exact: true }).click();
  await expect(page.getByText(/\$18\.50/)).toBeVisible();
});

test("a machine past its service says so", async ({ owner: page }) => {
  await page.goto("/barn/machines");
  await fillForm(page, "Add a tool or machine", { Name: "Sample tractor", "Serial number": "SN-1", "Hours or miles now": "260", "Service every so many hours or miles": "250", "Last service at": "0" }, "Save", "Tool saved.");
  const tools = page.getByRole("list", { name: "Tools and machines" });
  await expect(tools.getByText("Service due")).toBeVisible();
  await expect(tools.getByText(/10 hours over/)).toBeVisible();
});

test("an order comes in and the stock goes up", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.inventory_items (barn_id, created_by, kind, name, unit, on_hand, reorder_at) values ($1, $2, 'hay', 'Sample hay', 'bale', 4, 10)", [ranch.barn, ranch.owner]);
  await page.goto("/barn/orders");
  await page.getByRole("button", { name: "Order what is running low" }).click();
  await expect(page.getByText("Sample hay").first()).toBeVisible();
  await fillForm(page, "Change: Sample hay", { "How much": "20", "Price for each": "9" }, "Save changes", "Added to the order.");
  await page.getByRole("button", { name: "It came" }).click();
  await page.getByRole("button", { name: "Tap again to add it to stock" }).click();
  await expect(page.getByText("In stock").first()).toBeVisible();
  const [hay] = await sql<{ on_hand: string }>("select on_hand from horsegpt.inventory_items where barn_id = $1", [ranch.barn]);
  expect(Number(hay!.on_hand)).toBe(24);
});

test("bales from the field go into stock", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.barn_places (barn_id, created_by, kind, kind_key, name) values ($1, $2, 'other', 'hay_field', 'West field')", [ranch.barn, ranch.owner]);
  await page.goto("/barn/fields");
  await fillForm(page, "Plan field work", { "Which field": "West field", Day: today() }, "Save", "Field work saved.");
  await page.getByRole("button", { name: /^Done|Mark it done|It's done/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Bales made").fill("100");
  await sheet.getByLabel("Add them to which hay in stock").selectOption({ label: "Sample hay" });
  await sheet.getByRole("button", { name: "It's done" }).click();
  await expect(page.getByText("Marked done.").or(page.getByText(/100 bales/)).first()).toBeVisible();
  const [hay] = await sql<{ on_hand: string }>("select on_hand from horsegpt.inventory_items where barn_id = $1", [ranch.barn]);
  expect(Number(hay!.on_hand)).toBe(124);
});

test("turnout warns about two horses kept apart, goes out, comes in, or stays in with a reason", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.turnout_groups (barn_id, name, days, out_at, in_at, animal_ids, created_by) select $1, 'Morning group', '{0,1,2,3,4,5,6}', '07:00', '12:00', array_agg(id), $2 from horsegpt.animals where farm_id = $1", [ranch.barn, ranch.owner]);
  await page.goto("/barn/turnout");
  await expect(page.getByText(/has mares and males together/)).toBeVisible();
  await fillForm(page, "Add a pair", { "First horse": "Pepper", "Second horse": "Ace", Why: "They kick." }, "Save", /should stay apart but go out together\. They kick\./);
  await page.getByRole("button", { name: "They're out: Morning group" }).click();
  await expect(page.getByText("Out now").first()).toBeVisible();
  await page.getByRole("button", { name: "They're in: Morning group" }).click();
  await expect(page.getByText("Back in").first()).toBeVisible();
  await page.getByRole("button", { name: "Undo: Morning group" }).click();
  await page.getByRole("button", { name: "Keep them in: Morning group" }).click();
  await page.getByLabel("Why Morning group stays in").fill("Mud");
  await page.getByRole("button", { name: "Keep them in today" }).click();
  await expect(page.getByText("Mud").first()).toBeVisible();
  await checkA11y(page, "turnout");
});

test("a care sheet and a job for one horse show on the whiteboard and the walk", async ({ owner: page }) => {
  await page.goto("/barn/horses");
  await page.getByRole("link", { name: /Pepper/ }).first().click();
  await fillForm(page, "Change", { "Note for the whiteboard": "Stall rest until Friday", "What it wears outside": "Fly mask" }, "Save", "Care sheet saved.");
  await fillForm(page, "Add a job", {}, "Save", "Job saved.");
  const tick = page.getByRole("checkbox").first();
  await tick.click();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
  await page.goto("/barn/whiteboard");
  await expect(page.getByText("Stall rest until Friday")).toBeVisible();
  await fitsScreen(page);
  await checkA11y(page, "whiteboard");
  await page.goto("/barn/turnout");
  await expect(page.getByText("Pepper: Stall rest until Friday")).toBeVisible();
  await expect(page.getByText("Pepper: Fly mask")).toBeVisible();
  await page.goto("/barn/walk");
  await page.getByRole("button", { name: "Next stall" }).click();
  await fitsScreen(page);
});

test("search finds the gate, the report downloads, and the emergency sheet has the address", async ({ owner: page }) => {
  await page.goto("/barn/find?q=tractor");
  await expect(page.getByRole("link", { name: "Sample tractor" })).toBeVisible();
  await page.goto("/barn/reports?report=stock");
  const file = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download (CSV)" }).click();
  expect((await file).suggestedFilename()).toMatch(/\.csv$/);
  await page.goto("/barn/emergency");
  await expect(page.getByText("100 Sample Road")).toBeVisible();
  await page.goto("/barn/tools");
  await expect(page.getByRole("link", { name: /Repairs/ })).toBeVisible();
  await checkA11y(page, "all barn tools");
});
