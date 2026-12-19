// Google/Apple sign-in switch and the callback's error reading.
import { test } from "node:test";
import assert from "node:assert/strict";
import { enabledProviders, oauthFailure } from "../../src/features/accounts-signin/domain/providers.ts";

test("providers are off unless listed", () => {
  assert.deepEqual(enabledProviders(undefined), []);
  assert.deepEqual(enabledProviders(""), []);
  assert.deepEqual(enabledProviders("google"), ["google"]);
  assert.deepEqual(enabledProviders(" Apple , GOOGLE "), ["google", "apple"]);
  assert.deepEqual(enabledProviders("facebook,google"), ["google"]);
});

test("callback errors are told apart", () => {
  const p = (s) => new URLSearchParams(s);
  assert.equal(oauthFailure(p("code=abc")), null);
  assert.equal(oauthFailure(p("error=access_denied&error_description=The+user+denied")), "cancelled");
  assert.equal(oauthFailure(p("error=server_error&error_description=Database+error+saving+new+user")), "not_invited");
  assert.equal(oauthFailure(p("error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed")), "not_invited");
  assert.equal(oauthFailure(p("error=server_error&error_description=Something+else")), "failed");
});
