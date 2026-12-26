import { test } from "node:test";
import assert from "node:assert/strict";
import { airData, airStyle, boundsOf, inUnitedStates, middleOf } from "../../src/features/barn-manager/domain/air.ts";

const square = [{ lat: 32, lng: -98 }, { lat: 32, lng: -97 }, { lat: 34, lng: -97 }, { lat: 34, lng: -98 }];

test("middle and bounds of an outline", () => {
  assert.deepEqual(boundsOf(square), [[-98, 32], [-97, 34]]);
  assert.deepEqual(middleOf(square), { lat: 33, lng: -97.5 });
  assert.equal(boundsOf([]), null);
  assert.equal(middleOf(null), null);
});
test("shapes, spots and the drawn line become GeoJSON", () => {
  const data = airData([{ name: "North", points: square }, { name: "Too few", points: square.slice(0, 2) }], [{ name: "Gate", lat: 32, lng: -98 }], square.slice(0, 2));
  assert.deepEqual(data.features.map((f) => f.properties.kind), ["area", "line", "spot", "corner", "corner"]);
  const ring = data.features[0].geometry.coordinates[0];
  assert.equal(ring.length, square.length + 1);
  assert.deepEqual(ring[0], ring.at(-1));
  assert.deepEqual(ring[0], [-98, 32]);
  assert.equal(data.features[1].geometry.coordinates.length, 2);
});
test("three drawn corners close up, one corner is only a dot", () => {
  assert.equal(airData([], [], square.slice(0, 3)).features[0].geometry.coordinates.length, 4);
  assert.deepEqual(airData([], [], square.slice(0, 1)).features.map((f) => f.properties.kind), ["corner"]);
});
test("aerial source stops at zoom 16 and credits USGS", () => {
  const { air } = airStyle(airData([], [], [])).sources;
  assert.deepEqual([air.maxzoom, air.tileSize, air.attribution], [16, 256, "USGS The National Map"]);
});
test("rough box for the United States, with Alaska and Hawaii", () => {
  for (const [lat, lng] of [[32.2, -98.2], [61.2, -149.9], [52, 175], [21.3, -157.8]]) assert.equal(inUnitedStates(lat, lng), true);
  for (const [lat, lng] of [[51.5, -0.1], [-33.9, 151.2], [19.4, -99.1], [0, 0]]) assert.equal(inUnitedStates(lat, lng), false);
});
