import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Wave 6 Tools area: calculators, units, run timer and analysis, arena designer, emergency contacts and
// stall card, dressage practice tests, QR codes. Each test signs up a fresh member and uses the real database.

const PROOF = process.env.PROOF_DIR ?? "/home/claude/proof/wave6/tools";
async function shot(page: Page, name: string) {
  if (process.env.NO_PROOF) return;
  const device = test.info().project.name;
  await page.screenshot({ path: `${PROOF}/${name}-${device}.png`, fullPage: true });
}
// Same rules as helpers.checkA11y. The app shell's sidebar scroll area (components/shell/sidebar.tsx, shared by
// every page, not part of this area) is reported separately; everything this area renders is checked.
async function checkA11y(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
async function userId(email: string) {
  const [u] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return u.id;
}
async function addHorse(owner: string, name: string, barnName: string | null = null) {
  const [h] = await sql<{ id: string }>(
    "insert into horsegpt.animals (owner_id, name, barn_name, breed, color, sex, foal_year) values ($1, $2, $3, 'Quarter Horse', 'Bay', 'mare', 2016) returning id",
    [owner, name, barnName]);
  return h.id;
}

test("use a calculator: weight tape, then hay per day", async ({ page }) => {
  await signUpMember(page, "tools-calc");
  await page.goto("/tools");
  await expect(page.getByRole("heading", { name: "Tools", level: 1 })).toBeVisible();
  await checkA11y(page, "tools-hub");
  await shot(page, "hub");
  await page.getByRole("link", { name: /Weight tape/ }).click();
  await expect(page.getByRole("heading", { name: "Weight tape", level: 1 })).toBeVisible();
  await page.getByLabel("Heart girth (in)").fill("72");
  await page.getByLabel("Body length (in)").fill("66");
  await expect(page.getByTestId("calc-answer")).toContainText("About 1,037 lb");
  await checkA11y(page, "calc-weight");
  await shot(page, "calc-weight");
  await page.getByRole("link", { name: "Hay per day" }).click();
  await page.getByLabel("Body weight (lb)").fill("1000");
  await expect(page.getByTestId("calc-answer")).toContainText("20 lb of hay a day");
  await page.getByRole("link", { name: "Trailer and towing check" }).click();
  await page.getByLabel("Horse 1 weight (lb)").fill("1100");
  await page.getByLabel("Horse 2 weight (lb)").fill("1000");
  await page.getByLabel("Empty trailer weight (lb)").fill("4500");
  await page.getByLabel("Truck's towing rating (lb)").fill("9000");
  await expect(page.getByTestId("calc-answer")).toContainText("Within the rating");
  await page.getByLabel("Tack, hay and gear (lb)").fill("2500");
  await expect(page.getByTestId("calc-answer")).toContainText("Over the limit");
  await checkA11y(page, "calc-trailer");
  await page.getByRole("link", { name: "Foaling date" }).click();
  await page.getByLabel("Bred on (or first breeding)").fill("2026-04-01");
  await expect(page.getByTestId("calc-answer")).toContainText("March 7, 2027");
  await page.getByRole("link", { name: "Body condition score" }).click();
  await page.getByRole("button", { name: "Score 5" }).click();
  await expect(page.getByTestId("calc-answer")).toContainText("Moderate");
  await checkA11y(page, "calc-bcs");
});

test("switch units and see them applied everywhere", async ({ page }) => {
  const email = await signUpMember(page, "tools-units");
  await page.goto("/tools/settings");
  await checkA11y(page, "units");
  await expect(page.getByTestId("units-preview")).toContainText("1,100 lb");
  await page.getByRole("button", { name: /^Metric/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Units set to Metric" })).toBeVisible();
  await expect(page.getByTestId("units-preview")).toContainText("499 kg");
  await expect(page.getByTestId("units-preview")).toContainText("8 km");
  const [s] = await sql<{ units: string }>(
    `select s.units from horsegpt_lockbox.user_settings s join horsegpt_lockbox.links l on l.link_id = s.link_id join auth.users u on u.id = l.user_id where u.email = $1`, [email]);
  expect(s?.units).toBe("metric");
  await shot(page, "units");
  await page.goto("/tools/calculators/weight");
  await page.getByLabel("Heart girth (cm)").fill("182.88");
  await page.getByLabel("Body length (cm)").fill("167.64");
  await expect(page.getByTestId("calc-answer")).toContainText("About 470 kg");
  await page.goto("/tools/strides");
  await expect(page.getByLabel("Distance between the fences (m)")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByRole("button", { name: /^Metric/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^US/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Units set to US" })).toBeVisible();
  await page.goto("/tools/calculators/weight");
  await expect(page.getByLabel("Heart girth (in)")).toBeVisible();
});

test("course walk: distance to strides", async ({ page }) => {
  await signUpMember(page, "tools-strides");
  await page.goto("/tools/strides");
  await page.getByLabel("Distance between the fences (ft)").fill("48");
  await expect(page.getByTestId("stride-answer")).toContainText("3 strides");
  await expect(page.getByTestId("stride-answer")).toContainText("normal 3-stride");
  await page.getByLabel("Distance between the fences (ft)").fill("51");
  await expect(page.getByTestId("stride-answer")).toContainText("long 3-stride");
  await page.getByRole("button", { name: "Walking steps" }).click();
  await page.getByLabel("Number of walking steps").fill("20");
  await expect(page.getByTestId("stride-answer")).toContainText("4 strides");
  await checkA11y(page, "strides");
  await shot(page, "strides");
});

test("time a run with splits, save it, then see it in the analysis", async ({ page }) => {
  const email = await signUpMember(page, "tools-timer");
  await addHorse(await userId(email), "Docs Fast Lady", "Lady");
  await page.goto("/tools/timer");
  await checkA11y(page, "timer");
  const pad = page.locator("button[data-tap]");
  await pad.click(); // start
  await page.waitForTimeout(300);
  await pad.click(); // barrel 1
  await page.waitForTimeout(400);
  await page.keyboard.press("Space"); // barrel 2 by space bar
  await page.waitForTimeout(400);
  await pad.click(); // barrel 3
  await page.waitForTimeout(300);
  await pad.click(); // home: stops
  await expect(page.getByText("Done", { exact: true })).toBeVisible();
  await expect(page.getByTestId("timer-splits").getByRole("listitem")).toHaveCount(4);
  await expect(page.getByTestId("timer-splits")).toContainText("Barrel 2");
  await page.getByLabel("Where (optional)").fill("Home arena");
  await shot(page, "timer");
  await page.getByRole("button", { name: /^Save .* run$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toContainText("on Lady");
  const [row] = await sql<{ source: string; n: number; pattern: string; ms: number; sum: number }>(
    `select t.source, cardinality(t.splits_ms) n, t.pattern, t.run_time_ms ms, (select sum(x) from unnest(t.splits_ms) x)::int sum
       from horsegpt.training_logs t join auth.users u on u.id = t.rider_id where u.email = $1 and t.kind = 'run'`, [email]);
  expect(row).toMatchObject({ source: "timer", n: 4, pattern: "barrels" });
  expect(Math.abs(row.ms - row.sum)).toBeLessThanOrEqual(2);
  await page.getByRole("link", { name: "See your run analysis" }).click();
  await expect(page).toHaveURL(/\/tools\/runs$/);
  await expect(page.getByTestId("run-group")).toContainText("Lady · Barrels (cloverleaf)");
  // A show run typed in by hand, with splits.
  await page.getByLabel("Time in seconds").fill("15.9");
  await page.getByLabel("Split times (optional)").fill("3.1, 4.5, 5.2, 3.1");
  await page.getByRole("button", { name: "Save run" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toContainText("15.900");
  await expect(page.getByTestId("run-list").getByRole("listitem")).toHaveCount(2);
  await expect(page.getByTestId("run-group")).toContainText("Most time lost");
  await expect(page.getByTestId("run-group")).toContainText("Runs");
  // Which D?
  await page.getByLabel("Fastest time of the class (the 1D time)").fill("15.2");
  await page.getByLabel("Your time").fill("15.9");
  await expect(page.getByText("15.900 s lands in the 2D.")).toBeVisible();
  await checkA11y(page, "runs");
  await page.getByRole("heading", { name: "Analysis", exact: true }).evaluate((el) => el.scrollIntoView());
  await shot(page, "runs");
});

test("design an arena, measure it, save it and open it again", async ({ page }) => {
  await signUpMember(page, "tools-arena");
  await page.goto("/tools/arena");
  await checkA11y(page, "arena-list");
  await page.getByRole("link", { name: /Barrel cloverleaf/ }).click();
  await expect(page.getByTestId("arena-item-0")).toBeVisible();
  await page.getByRole("button", { name: "Measure distance" }).click();
  await page.getByTestId("arena-item-0").focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("arena-item-1").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("arena-status")).toContainText("Distance: 90 ft");
  await page.getByRole("button", { name: "Measure distance" }).click();
  // Add a cone and move it with the keyboard, and drag barrel 3 with the pointer.
  await page.getByRole("button", { name: "Cone", exact: true }).click();
  await page.getByTestId("arena-item-4").focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByTestId("arena-status")).toContainText("Cone 1");
  const b3 = page.getByTestId("arena-item-2");
  const box = (await b3.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  await page.getByLabel("Name").fill("Tuesday barrels");
  await checkA11y(page, "arena-editor");
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page).toHaveURL(/\/tools\/arena\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Tuesday barrels", level: 1 })).toBeVisible();
  await expect(page.getByTestId("arena-item-4")).toBeVisible();
  await shot(page, "arena-editor");
  await page.getByRole("link", { name: "All designs" }).click();
  await expect(page.getByTestId("design-list")).toContainText("Tuesday barrels");
  await expect(page.getByTestId("design-list")).toContainText("5 items");
  await page.getByRole("button", { name: "Rename Tuesday barrels" }).click();
  await page.getByLabel("New name").fill("Thursday barrels");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("design-list")).toContainText("Thursday barrels");
  await shot(page, "arena-list");
  await page.getByRole("link", { name: "Thursday barrels" }).click();
  await expect(page.getByRole("heading", { name: "Thursday barrels", level: 1 })).toBeVisible();
  await expect(page.getByTestId("arena-item-4")).toBeVisible();
});

test("add an emergency contact and open a stall card", async ({ page }) => {
  const email = await signUpMember(page, "tools-stall");
  const uid = await userId(email);
  const horse = await addHorse(uid, "Smart Little Pepper", "Pepper");
  const [vet] = await sql<{ id: string }>(
    "insert into horsegpt.providers (created_by, kind, name, business_name, phone, after_hours_phone) values ($1, 'vet', 'Dr. Field', 'Valley Equine', '555-010-2000', '555-010-2999') returning id", [uid]);
  await sql("insert into horsegpt.provider_horses (provider_id, animal_id, is_primary, created_by) values ($1, $2, true, $3)", [vet.id, horse, uid]);
  const [plan] = await sql<{ id: string }>("insert into horsegpt.feed_plans (animal_id, feeding_time, created_by) values ($1, 'morning', $2) returning id", [horse, uid]);
  await sql("insert into horsegpt.feed_items (plan_id, kind, product, amount, unit, created_by) values ($1, 'hay', 'Grass hay', 2, 'flakes', $2)", [plan.id, uid]);
  await sql("insert into horsegpt.medication_plans (animal_id, drug, dose, dose_unit, route, every_hours, starts_at, created_by) values ($1, 'Bute', 1, 'g', 'oral', 12, now(), $2)", [horse, uid]);

  await page.goto("/tools/emergency");
  await checkA11y(page, "emergency-empty");
  await page.getByLabel("Name").fill("Sam Barnes");
  await page.getByLabel("Phone").fill("555-010-3000");
  await page.getByLabel("Who they are (optional)").fill("owner");
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added Sam Barnes" })).toBeVisible();
  await expect(page.getByTestId("contact-list")).toContainText("555-010-3000");
  await page.getByLabel("Name").fill("Pat");
  await page.getByLabel("Phone").fill("12");
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByRole("status").filter({ hasText: "at least 7 digits" })).toBeVisible();
  await checkA11y(page, "emergency");
  await shot(page, "emergency");

  await page.goto("/tools/stall-card");
  await page.getByRole("link", { name: /Pepper/ }).click();
  const card = page.getByTestId("stall-card");
  await expect(card).toContainText("Pepper");
  await expect(card).toContainText("Smart Little Pepper");
  await expect(card).toContainText("Sam Barnes");
  await expect(card).toContainText("Dr. Field");
  await expect(card).toContainText("555-010-2999");
  await expect(card).toContainText("Morning: Grass hay 2 flakes");
  await expect(card).toContainText("Bute 1 g by mouth, twice a day");
  await page.getByLabel("Allergies and notes").fill("No penicillin");
  await expect(card).toContainText("No penicillin");
  await expect(card.getByRole("img", { name: /QR code/ })).toBeVisible();
  await expect(page.getByText("shows phone numbers to anyone walking past")).toBeVisible();
  await checkA11y(page, "stall-card");
  await shot(page, "stall-card");
});

test("read a dressage practice test step by step", async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = [];
    (window as unknown as { __said: string[] }).__said = said;
    const fake = {
      speak(u: SpeechSynthesisUtterance) { said.push(u.text); setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 50); },
      cancel() {}, pause() {}, resume() {}, getVoices: () => [],
    };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  });
  await signUpMember(page, "tools-dressage");
  await page.goto("/tools/dressage");
  await checkA11y(page, "dressage-list");
  await expect(page.getByRole("link", { name: /usef\.org/ })).toBeVisible();
  await page.getByRole("link", { name: /Intro walk-trot/ }).click();
  await expect(page.getByTestId("dressage-current")).toContainText("Movement 1 of 10");
  await page.getByRole("button", { name: "Next movement" }).click();
  await page.getByRole("button", { name: "Next movement" }).click();
  await expect(page.getByTestId("dressage-current")).toContainText("Movement 3 of 10");
  await expect(page.getByTestId("dressage-current")).toContainText("H – E – K");
  await checkA11y(page, "dressage-learn");
  await page.getByRole("tab", { name: "Practise" }).click();
  await expect(page.getByTestId("dressage-arena")).toBeVisible();
  await page.getByRole("button", { name: "Next movement" }).click();
  await expect(page.getByTestId("dressage-arena")).toHaveAttribute("aria-label", /Movement 4: A, Circle left 20 metres/);
  await shot(page, "dressage-practise");
  await page.getByRole("tab", { name: "Read out" }).click();
  await page.getByLabel(/Wait between movements/).fill("2");
  await page.getByRole("button", { name: "Carry on reading" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __said: string[] }).__said[0])).toMatch(/^Movement 4\. A\. Circle left/);
  await expect(page.getByTestId("dressage-current")).toContainText("Movement 5 of 10", { timeout: 6000 });
  await page.getByRole("button", { name: "Pause" }).click();
  await checkA11y(page, "dressage-read");
});

test("make QR codes for a link and a horse's page", async ({ page }) => {
  const email = await signUpMember(page, "tools-qr");
  await addHorse(await userId(email), "Hollywood Dun It", "Dunny");
  await page.goto("/tools/qr");
  await expect(page.getByRole("img", { name: /QR code linking to Dunny/ })).toBeVisible();
  await page.getByRole("button", { name: "Any link or text" }).click();
  await page.getByLabel("Link or text").fill("https://example.com/barn-wifi");
  await expect(page.getByRole("img", { name: "QR code for your text" })).toBeVisible();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download picture (PNG)" }).click();
  expect((await dl).suggestedFilename()).toBe("qr-code.png");
  await checkA11y(page, "qr");
  await shot(page, "qr");
});
