import { expect, test } from "@playwright/test";
const inPart = Boolean(process.env.PART);
test("a one", () => { expect(inPart && process.env.SIZE === "phone" && process.env.GITHUB_RUN_ATTEMPT === "1").toBe(false); });
test("a two", () => { expect(2).toBe(2); });
