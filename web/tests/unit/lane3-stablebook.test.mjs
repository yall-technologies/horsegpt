import { test } from "node:test";
import assert from "node:assert/strict";
import { keepRegisteredName, displayName, lockRegistryRef } from "../../src/features/stablebook/domain/names.ts";
import { recordOwnerOfRecord, setCurrentOwner } from "../../src/features/stablebook/domain/owners.ts";
import { sharesBalance, ledgerCascade } from "../../src/features/stablebook/domain/shares.ts";
import { dnaQuote, vglPapersReady } from "../../src/features/stablebook/domain/dna.ts";
import { closeTemporal } from "../../src/features/stablebook/domain/temporal.ts";

test("barn name never overwrites registered name", () => {
  const next = keepRegisteredName({ registered: "Sample Dusty Echo", barn: "Dusty" }, "Echo");
  assert.equal(next.registered, "Sample Dusty Echo");
  assert.equal(next.barn, "Echo");
  assert.equal(displayName(next), "Echo (Sample Dusty Echo)");
});

test("verified registry_ref stays locked", () => {
  assert.equal(lockRegistryRef("AQHA-1", true, "AQHA-2"), "AQHA-1");
  assert.equal(lockRegistryRef(null, false, "AQHA-2"), "AQHA-2");
});

test("G4 owner history never overwrites current_owner", () => {
  const start = { currentOwner: "Ada", history: [{ name: "Ada", startedOn: "2024-01-01", endedOn: null }] };
  const next = recordOwnerOfRecord(start, "Bea", "2026-01-01");
  assert.equal(next.currentOwner, "Ada");
  assert.equal(next.history.at(-1)?.name, "Bea");
  assert.equal(setCurrentOwner(next, "Bea").currentOwner, "Bea");
});

test("co-owner shares must total 100 percent and cascade to BarnLedger", () => {
  const rows = [
    { holderKind: "llc", holderLabel: "Oak LLC", shareBps: 6000, permission: "edit" },
    { holderKind: "family", holderLabel: "Kim family", shareBps: 4000, permission: "view" },
  ];
  assert.equal(sharesBalance(rows), true);
  assert.equal(ledgerCascade("edit"), true);
  assert.equal(ledgerCascade("view"), false);
});

test("DNA price is DB-driven and VGL papers need a PDF", () => {
  const prices = [{ labKey: "uc_davis_vgl", labLabel: "UC Davis VGL", priceCents: 4500, deliversPdf: true }];
  assert.equal(dnaQuote(prices, "uc_davis_vgl")?.priceCents, 4500);
  assert.equal(vglPapersReady({ labKey: "uc_davis_vgl", papersPdfPath: "papers.pdf" }), true);
});

test("owned_by boarded_at leased_by close with valid_to", () => {
  const closed = closeTemporal([{ relation: "owned_by", validTo: null, active: true }], "owned_by", "2026-12-21");
  assert.equal(closed[0]?.active, false);
  assert.equal(closed[0]?.validTo, "2026-12-21");
});
