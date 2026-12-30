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

const T = Date.now(), ago = (days: number) => chicagoYmd(new Date(T - days * 86_400_000));
const SAYS = {
  en: { low: "Pulse 18: Well below normal for pulse (28 to 44). Call your vet now.", slow: "Breathing 4: Well below normal for breathing (8 to 16). Call your vet now.",
    since: "Not checked again since", hot: "Left front: pounding pulse. Call your vet now.", calm: "Nothing stronger or warmer than normal in what was checked." },
  es: { low: "Pulso 18: Muy por debajo de lo normal para el pulso (28 a 44). Llama a tu veterinario ahora.", slow: "Respiración 4: Muy por debajo de lo normal para la respiración (8 a 16). Llama a tu veterinario ahora.",
    since: "Sin volver a revisar desde el", hot: "Mano izquierda: pulso muy fuerte. Llama a tu veterinario ahora.", calm: "Nada más fuerte ni más caliente de lo normal en lo que se revisó." },
};
const noSideways = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

for (const lang of ["en", "es"] as const) {
  test(`a very low pulse and very slow breathing show the red box; old, settled and normal readings don't (${lang})`, async ({ page, context, baseURL }) => {
    test.setTimeout(180_000);
    const ids = await member(page, `vetnowlow${lang}`, { horses: ["Low Pulse", "Slow Breath", "Old Settled", "Old Alone", "All Normal"] });
    await context.addCookies([{ name: "hg_lang", value: lang, url: baseURL! }]);
    const box = page.locator("#vitals").getByRole("status").filter({ has: page.getByRole("heading", { name: TITLE[lang], exact: true }) });
    for (const [name, danger, line] of [["Low Pulse", { pulse: "18", temp: "102" }, SAYS[lang].low], ["Slow Breath", { resp: "4" }, SAYS[lang].slow]] as const) {
      await log(page, ids[name]!, danger, 1);
      await log(page, ids[name]!, WEIGHT, 2);
      await expect(box).toContainText(line);
      await noSideways(page);
      await checkA11y(page, `${name} ${lang}`);
      await box.screenshot({ path: test.info().outputPath(`${name.replace(" ", "-")}-${lang}.png`) });
    }
    const save = (name: string, on: string, details: Record<string, unknown>) => healthRecord(ids[name]!, { kind: "measurement", on, details: { vitals: true, ...details } });
    await save("Old Settled", ago(90), { temp_f: 104 });
    await save("Old Settled", ago(90), { temp_f: 100.2 });
    await save("Old Alone", ago(90), { temp_f: 104 });
    await save("All Normal", ago(1), { temp_f: 100, pulse: 36, resp: 12 });
    await save("All Normal", ago(0), { temp_f: 100.4, pulse: 30, resp: 9, weight_lb: 1100 });
    for (const [name, boxes] of [["Old Settled", 0], ["Old Alone", 1], ["All Normal", 0]] as const) {
      await page.goto(`/care/${ids[name]}`);
      await expect(page.locator("#vitals").getByRole("button", { name: /^(Remove the reading|Quitar)/ })).toHaveCount(name === "Old Alone" ? 1 : 2);
      await expect(box).toHaveCount(boxes);
    }
  });

  test(`a hot foot yesterday keeps its call-your-vet line until that foot is checked again (${lang})`, async ({ page, context, baseURL }) => {
    const horse = (await member(page, `vetnowfeet${lang}`, { horses: [HORSE] }))[HORSE]!, cool = { pulse: "normal", heat: "normal" };
    await context.addCookies([{ name: "hg_lang", value: lang, url: baseURL! }]);
    const save = (on: string, feet: Record<string, unknown>) => healthRecord(horse, { kind: "digital_pulse", on, details: { tool: "foot_log", feet } });
    await save(ago(1), { lf: { pulse: "bounding", heat: "hot" } });
    await save(ago(0), { rf: cool });
    await page.goto(`/health/laminitis?horse=${horse}`);
    const box = page.getByRole("status").filter({ hasText: SAYS[lang].since });
    await expect(box).toContainText(SAYS[lang].hot);
    await expect(page.getByText(SAYS[lang].calm)).toHaveCount(0);
    await noSideways(page);
    await checkA11y(page, `hot foot ${lang}`);
    await box.screenshot({ path: test.info().outputPath(`Hot-Foot-${lang}.png`) });
    await save(ago(0), { lf: cool });
    await page.reload();
    await expect(page.getByText(SAYS[lang].calm)).toBeVisible();
    await expect(box).toHaveCount(0);
  });
}
