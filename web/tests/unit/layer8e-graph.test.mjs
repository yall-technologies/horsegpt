// Layer 8E graph contract: entity types, chip roles, and manifest fields.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTITY_TYPES, ENTITY_CHIP_ROLES } from "../../src/core/graph/entity-types.ts";
import { GRAPH_AI_TOOLS } from "../../src/core/ai/tool-registry.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ENTITY_COUNT = 24;
const ROLE_COUNT = 8;

test("ident.things ontology lists 24 entity types and 8 chip roles", () => {
  assert.equal(ENTITY_TYPES.length, ENTITY_COUNT);
  assert.equal(ENTITY_CHIP_ROLES.length, ROLE_COUNT);
  assert.equal(ENTITY_TYPES.includes("animal"), true);
  assert.equal(ENTITY_CHIP_ROLES.includes("Horse"), true);
});

test("graph AI tools declare read, navigate, safe_write, and high_risk_write", () => {
  assert.equal(GRAPH_AI_TOOLS.graph_read.risk, "read");
  assert.equal(GRAPH_AI_TOOLS.graph_navigate.risk, "navigate");
  assert.equal(GRAPH_AI_TOOLS.graph_safe_write.risk, "safe_write");
  assert.equal(GRAPH_AI_TOOLS.graph_high_risk_write.risk, "high_risk_write");
});

test("every mini-app manifest carries the graph contract fields", () => {
  const root = new URL("../../src/features/", import.meta.url);
  for (const name of readdirSync(root)) {
    const path = join(root.pathname, name, "manifest.ts");
    let text = "";
    try { text = readFileSync(path, "utf8"); } catch { continue; }
    for (const field of ["ownedNodeTypes", "consumedNodeTypes", "emittedEvents", "graphPathways", "aiTools"]) {
      assert.equal(text.includes(`${field}:`), true, `${name} missing ${field}`);
    }
  }
});
