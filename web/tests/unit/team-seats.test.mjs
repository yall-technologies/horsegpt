import test from "node:test";
import assert from "node:assert/strict";
import { isSeatRole, paysForTeam, seatError } from "../../src/features/plans-billing/domain/team-seats.ts";

test("each database refusal gets its own words", () => {
  assert.equal(seatError("HG_NO_SEATS: all 3 seats are used; add a seat first"), "full");
  assert.equal(seatError('duplicate key value violates unique constraint "team_seats_one_email"'), "twice");
  assert.equal(seatError("Only the plan owner can give roles"), "allowed");
  assert.equal(seatError("HG_SEAT_NOT_FOR_YOU: this team invite is for a different email or already used"), "notYours");
  assert.equal(seatError("connection reset"), "failed");
});

test("nobody can be made an owner from the form", () => {
  assert.equal(isSeatRole("owner"), false);
  assert.equal(isSeatRole("manager"), true);
});

test("the payer is told apart from the people they added", () => {
  const seats = [{ role: "owner", user_id: "payer" }, { role: "manager", user_id: "helper" }];
  assert.equal(paysForTeam(seats, "payer"), true);
  assert.equal(paysForTeam(seats, "helper"), false);
  assert.equal(paysForTeam([{ role: "owner", user_id: undefined }], undefined), false);
});
