import { test } from "node:test";
import assert from "node:assert/strict";
import { answerWithCitation, citationOf, searchVault } from "../../src/features/knowledge-vaults/domain/rrf.ts";

const today = "2026-12-21";

function chunk(partial) {
  return {
    id: partial.id,
    notebookId: partial.notebookId,
    tenantId: partial.tenantId,
    visibility: partial.visibility ?? "private",
    ruleCode: partial.ruleCode,
    sectionTitle: partial.sectionTitle ?? "Section",
    pageNo: partial.pageNo ?? 1,
    precedenceRank: partial.precedenceRank,
    seasonYear: 2026,
    effectiveFrom: "2026-01-01",
    effectiveTo: partial.effectiveTo ?? null,
    orgLabel: partial.orgLabel ?? "WPRA",
    body: partial.body,
    sparseRank: partial.sparseRank ?? 1,
    denseRank: partial.denseRank ?? 1,
  };
}

const ground = chunk({
  id: "g", notebookId: "n1", tenantId: "biz-a", ruleCode: "GR-1", precedenceRank: 1,
  body: "helmet required in the alley",
});
const season = chunk({
  id: "s", notebookId: "n1", tenantId: "biz-a", ruleCode: "SR-9", precedenceRank: 3,
  body: "helmet optional in the alley",
});
const other = chunk({
  id: "o", notebookId: "n2", tenantId: "biz-b", ruleCode: "BZ-2", precedenceRank: 4,
  body: "private barn fee is 40",
});

test("exact rule retrieval includes Org Rule Page Effective Date citation", () => {
  const ans = answerWithCitation([ground, season], "biz-a", today, "helmet");
  assert.equal(ans.refused, false);
  assert.equal(ans.citation, citationOf(ground));
  assert.match(ans.text, /\[WPRA · GR-1 · Page 1 · 2026-01-01\]/);
});

test("Event Ground Rule precedence overrides the season rulebook", () => {
  const hits = searchVault([season, ground], "biz-a", today, "helmet");
  assert.equal(hits[0].ruleCode, "GR-1");
});

test("refusal when no cited rule is present", () => {
  const ans = answerWithCitation([ground], "biz-a", today, "laser show");
  assert.equal(ans.refused, true);
});

test("zero cross-tenant leak between two private business notebooks", () => {
  const hitsA = searchVault([ground, other], "biz-a", today, "barn");
  const hitsB = searchVault([ground, other], "biz-b", today, "helmet");
  assert.equal(hitsA.length, 0);
  assert.equal(hitsB.length, 0);
  const own = searchVault([ground, other], "biz-b", today, "barn");
  assert.equal(own[0].tenantId, "biz-b");
});
