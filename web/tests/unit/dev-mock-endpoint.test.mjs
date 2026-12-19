import { test } from "node:test";
import assert from "node:assert/strict";
import { isDevMockEndpoint } from "../../src/core/net/dev-mock-endpoint.ts";

const URL_ = "http://127.0.0.1:4010/v1";

test("the fake AI address passes only under next dev with the exact address set", () => {
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "development", MOCK_AI_BASE_URL: URL_ }), true);
});

test("a GitHub Actions click-through run may use it, but never on Vercel", () => {
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "production", GITHUB_ACTIONS: "true", MOCK_AI_BASE_URL: URL_ }), true);
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "production", GITHUB_ACTIONS: "true", VERCEL: "1", MOCK_AI_BASE_URL: URL_ }), false);
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "production", GITHUB_ACTIONS: "1", MOCK_AI_BASE_URL: URL_ }), false);
});

test("production and test builds never let a local address through", () => {
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "production", MOCK_AI_BASE_URL: URL_ }), false);
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "test", MOCK_AI_BASE_URL: URL_ }), false);
  assert.equal(isDevMockEndpoint(URL_, { MOCK_AI_BASE_URL: URL_ }), false);
});

test("any other address, or no address set, still gets the full check", () => {
  assert.equal(isDevMockEndpoint("http://127.0.0.1:9999/v1", { NODE_ENV: "development", MOCK_AI_BASE_URL: URL_ }), false);
  assert.equal(isDevMockEndpoint("http://169.254.169.254/", { NODE_ENV: "development", MOCK_AI_BASE_URL: URL_ }), false);
  assert.equal(isDevMockEndpoint(URL_, { NODE_ENV: "development" }), false);
  assert.equal(isDevMockEndpoint("", { NODE_ENV: "development", MOCK_AI_BASE_URL: "" }), false);
});
