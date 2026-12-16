// Unit tests for the business directory helpers.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { directoryHref, isLinkRole, safeWebsite, websiteLabel } from "../../lib/directory-core.ts";

test("only http(s) websites without credentials are shown", () => {
  assert.equal(safeWebsite("https://dm.example/"), "https://dm.example/");
  assert.equal(safeWebsite("http://dm.example"), "http://dm.example/");
  assert.equal(safeWebsite("javascript:alert(1)"), null);
  assert.equal(safeWebsite("https://user:pw@dm.example"), null);
  assert.equal(safeWebsite("not a url"), null);
  assert.equal(safeWebsite(null), null);
});

test("website label is short and readable", () => {
  assert.equal(websiteLabel("https://www.dmstables.example/"), "dmstables.example");
  assert.equal(websiteLabel("https://dm.example/barn/"), "dm.example/barn");
});

test("directory links keep the filters", () => {
  assert.equal(directoryHref({}), "/businesses");
  assert.equal(directoryHref({ q: "double m", state: "TX", page: 2 }), "/businesses?q=double+m&state=TX&page=2");
});

test("only known link roles are accepted", () => {
  assert.ok(isLinkRole("rides_for"));
  assert.ok(!isLinkRole("owner"));
});
