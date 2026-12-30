import { expect, test, type Page } from "@playwright/test";
import { checkA11y } from "./helpers";
import { healthRecord } from "./horse-health-seed";
import { chicagoYmd, member } from "./w2c-member";

// The red "call your vet" box: a dangerous reading shows whatever else was saved that day and in whatever order, in English and Spanish.
const HORSE = "Sample Pepper", FEVER = { temp: "104", pulse: "72" }, WEIGHT = { weight: "1100" }, FINE = { temp: "100.2", pulse: "36" };
const TITLE = { en: "Call your vet now", es: "Llama a tu veterinario ahora" };

/** Saves one reading from the form, then opens the page again with `count` readings on it. */
async function log(page: Page, horse: string, numbers: Record<string, string>, count: number) {
  await page.goto(`/care/${horse}`);
  const form = page.getByRole("dialog");
  await expect(async () => { // a tap before the page is ready does nothing, so tap again
    if (!(await form.isVisible())) await page.locator("#vitals button").first().click();
    await expect(form).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const [box, n] of Object.entries(numbers)) await form.locator(`[name=${box}]`).fill(n);
  await form.locator("button[type=submit]").click();
  await expect(page.getByTestId("vitals-toast")).toBeVisible();
  await page.goto(`/care/${horse}`);
  await expect(page.locator("#vitals").getByRole("button", { name: /^(Remove the reading|Quitar)/ })).toHaveCount(count);
}

for (const lang of ["en", "es"] as const) {
  test(`a fever shows the red box whatever else was saved that day (${lang})`, async ({ page, context, baseURL }) => {
    test.setTimeout(180_000);
    const names = ["Weight First", "Fever First", "Better Later"], ids = await member(page, `vetnow${lang}`, { horses: names });
    await context.addCookies([{ name: "hg_lang", value: lang, url: baseURL! }]);
    const box = page.getByRole("status").filter({ has: page.getByRole("heading", { name: TITLE[lang], exact: true }) });
    const better = page.getByText(lang === "en" ? "A later check that day was better. Call your vet anyway: it can turn bad again."
      : "Una revisión más tarde ese día salió mejor. Llama a tu veterinario de todos modos: puede volver a empeorar.");
    for (const [name, saves] of [["Weight First", [WEIGHT, FEVER]], ["Fever First", [FEVER, WEIGHT]], ["Better Later", [FEVER, FINE]]] as const) {
      await log(page, ids[name]!, saves[0], 1);
      await log(page, ids[name]!, saves[1], 2);
      await expect(box).toContainText("104");
      await expect(box).toContainText("72");
      await expect(better).toHaveCount(name === "Better Later" ? 1 : 0);
      await checkA11y(page, `${name} ${lang}`);
      await box.screenshot({ path: test.info().outputPath(`${name.replace(" ", "-")}-${lang}.png`) });
    }
  });
}

test("a fever saved as a care record shows the red box too", async ({ page }) => {
  const horse = (await member(page, "vetnowrec", { horses: [HORSE] }))[HORSE]!;
  await page.goto(`/care/${horse}?tab=vet&add=vitals`);
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("What happened")).toHaveValue("vitals");
  await form.locator("[name=v_temp]").fill("104");
  await form.locator("button[type=submit]").click();
  await expect(page.getByText(/^Saved: /).first()).toBeVisible();
  await log(page, horse, WEIGHT, 2);
  await expect(page.getByRole("heading", { name: TITLE.en, exact: true })).toBeVisible();
});

test("a hot foot stays on the page when another foot is checked before and after it that day", async ({ page }) => {
  const horse = (await member(page, "vetnowfoot", { horses: [HORSE] }))[HORSE]!, on = chicagoYmd(new Date());
  for (const feet of [{ rf: { pulse: "normal", heat: "normal" } }, { lf: { pulse: "bounding", heat: "hot" } }, { rh: { pulse: "normal", heat: "normal" } }])
    await healthRecord(horse, { kind: "digital_pulse", on, details: { tool: "foot_log", feet } });
  await page.goto(`/health/laminitis?horse=${horse}`);
  await expect(page.getByText(/Left front: pounding pulse\. Call your vet now\./).first()).toBeVisible();
});
