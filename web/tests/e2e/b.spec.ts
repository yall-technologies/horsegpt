import { expect, test } from "@playwright/test";
(process.env.SIZE === "laptop" ? test.skip : test)("b one", () => { expect(1).toBe(1); });
test("b two", () => { expect(2).toBe(2); });
