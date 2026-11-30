import { test } from "node:test";
import assert from "node:assert/strict";
import { swarmHandoff } from "../lib/swarmOrchestration.ts";

test("the human owns the objective and acceptance, not the Director", () => {
  const state = { reported: 3, cleared: 18, blocked: false, accepted: false };
  assert.deepEqual(swarmHandoff("idle", state), [
    "Set the goal", "Awaiting the goal", "Awaiting the plan", "Awaiting assignments",
  ]);
  assert.equal(swarmHandoff("done", state)[0], "Review the result");
  assert.equal(swarmHandoff("done", { ...state, accepted: true })[0], "Result accepted by you");
});

test("the Director coordinates, Dispatchers verify and Implementors return work", () => {
  const state = { reported: 2, cleared: 17, blocked: false, accepted: false };
  assert.equal(swarmHandoff("deciding", state)[1], "Scoping the objective");
  assert.equal(swarmHandoff("dispatched", state)[2], "Assigning room tasks");
  assert.equal(swarmHandoff("working", state)[2], "2 of 3 room reports submitted");
  assert.equal(swarmHandoff("working", state)[3], "17 items completed");
  assert.equal(swarmHandoff("summarizing", state)[1], "Reviewing room reports");
});

test("a stuck room escalates without turning an unresolved run into acceptance", () => {
  const state = { reported: 0, cleared: 1, blocked: true, accepted: false };
  assert.deepEqual(swarmHandoff("working", state), [
    "Decision needed from you", "Escalated to the Executive", "Escalated a blocked room", "1 item completed",
  ]);
});
