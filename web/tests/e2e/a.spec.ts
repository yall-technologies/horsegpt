import { expect, test } from "@playwright/test";
test("a one", async () => {
  test.setTimeout(600_000);
  if (process.env.PART && process.env.SIZE === "phone") await new Promise((r) => setTimeout(r, 400_000));
  expect(1).toBe(1);
});
test("a two", () => { expect(2).toBe(2); });
