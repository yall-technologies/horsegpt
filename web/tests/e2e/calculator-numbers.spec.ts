import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// A typed number is never guessed, and the trailer never says all clear with a box missing. Boxes are found by id ending.
const WORDS = {
  en: {
    unclear: "We can't tell if that dot or comma means thousands or a decimal.", marks: "The marks can't be more than what one whole tube treats.",
    missing: "Still missing:", horse: "A horse's weight", ok: "Within the rating", over: "Over the limit",
  },
  es: {
    unclear: "No sabemos si ese punto o coma marca miles o decimales.", marks: "Las marcas no pueden ser más de lo que trata un tubo entero.",
    missing: "Todavía falta:", horse: "El peso de un caballo", ok: "Dentro de la capacidad", over: "Pasa del límite",
  },
};
const box = (page: Page, end: string) => page.locator(`input[id$="-${end}"]`);
const answerOf = (page: Page) => page.getByTestId("calc-answer");

async function open(page: Page, lang: "en" | "es", path: string) {
  await signUpMember(page, "calc-numbers");
  if (lang === "es") await page.context().addCookies([{ name: "hg_lang", value: "es", url: page.url() }]);
  await page.goto(path);
}
async function screen(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} is wider than the screen`).toBe(true);
  await checkA11y(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test.beforeEach(() => { test.setTimeout(90_000); });

for (const lang of ["en", "es"] as const) {
  const w = WORDS[lang];

  test(`dewormer asks again instead of guessing (${lang})`, async ({ page }) => {
    await open(page, lang, "/tools/calculators/dewormer");
    const answer = answerOf(page), weight = box(page, "w"), alert = page.locator('[role="alert"][id$="-w-problem"]');
    const noDose = async () => {
      await expect(answer).not.toContainText(/\d\s*(tube|tubo)/i);
      await expect(answer).not.toContainText("250");
    };
    // The page may not be live yet when the first number goes in, so put it in until it takes.
    await expect(async () => {
      await weight.fill(""); await weight.fill("1.250");
      await expect(alert).toContainText(w.unclear, { timeout: 1500 });
    }).toPass({ timeout: 20_000 });
    await box(page, "t").fill("1250");
    await expect(weight).toHaveAttribute("aria-invalid", "true");
    await noDose();

    await weight.fill("1,250");
    await expect(alert).toHaveCount(0);
    await expect(answer).toContainText(lang === "en" ? /dose for:?\s*1,250\s*lb/i : /1,250\s*lb/);

    await box(page, "s").fill("");
    await noDose();
    await box(page, "s").fill("1500");
    await expect(answer).toContainText(w.marks);
    await expect(answer).not.toContainText(/\d\s*(tube|tubo)/i);
    await screen(page, `dewormer-${lang}`);
  });

  test(`trailer gives no all clear with a box missing (${lang})`, async ({ page }) => {
    await open(page, lang, "/tools/calculators/trailer");
    const answer = answerOf(page);
    const notClear = async () => {
      await expect(answer).toContainText(w.missing);
      await expect(answer).not.toContainText(w.ok);
    };
    await expect(async () => {
      await box(page, "h0").fill(""); await box(page, "h0").fill("1100");
      await expect(answer).toContainText(w.missing, { timeout: 1500 });
    }).toPass({ timeout: 20_000 });
    for (const [end, value] of [["t", "4500"], ["k", "0"], ["w", "0"], ["o", "0"], ["r", "9000"]] as const) await box(page, end).fill(value);
    await notClear();
    await expect(answer).toContainText(w.horse);

    await box(page, "h1").fill("1.250");
    await expect(box(page, "h1")).toHaveAttribute("aria-invalid", "true");
    await notClear();
    await expect(answer).toContainText(w.horse);

    await box(page, "h1").fill("1000");
    await expect(answer).toContainText(w.ok);
    await box(page, "k").fill("");
    await notClear();

    await box(page, "r").fill("5000");
    await expect(answer).toContainText(w.over);
    await notClear();
    await screen(page, `trailer-${lang}`);
  });
}
