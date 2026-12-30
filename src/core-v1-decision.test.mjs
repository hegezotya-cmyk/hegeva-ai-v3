import assert from "node:assert/strict";
import test from "node:test";
import { runCoreV1Decision } from "./core-v1-decision.js";

const emptyWorkspace = {
  customers: [],
  invoices: [],
  tasks: [],
  messages: [],
  documents: [],
  expenses: [],
};

test("missing workspace and empty D1 results produce an empty Core decision", () => {
  assert.doesNotThrow(() => runCoreV1Decision(undefined, true));
  assert.doesNotThrow(() => runCoreV1Decision({}, true));
  assert.doesNotThrow(() => runCoreV1Decision(emptyWorkspace, true));
});

test("invalid JSON fallback to empty arrays is safe", () => {
  let parsed = [];
  try { parsed = JSON.parse("{invalid"); } catch { parsed = []; }
  assert.doesNotThrow(() => runCoreV1Decision({ ...emptyWorkspace, customers: parsed }, true));
});

test("valid JSON with non-array collections is ignored safely", () => {
  const malformed = JSON.parse('{"customers":{"unexpected":"object"},"invoices":"not-an-array"}');
  const result = runCoreV1Decision({ ...emptyWorkspace, ...malformed }, true);
  assert.equal(result.coreSignals._context.customers, 0);
});

test("null, primitive and malformed nested records cannot crash Core", () => {
  const result = runCoreV1Decision({
    ...emptyWorkspace,
    customers: [null, 4, "bad", { customerStatus: "lead" }],
    invoices: [{ type: "invoice", items: { bad: true } }, { type: "invoice", items: [null, 4] }],
    messages: [{ sourceId: "fixture", content: { bad: true }, workflowStatus: "draft" }],
    businessKnowledge: { items: { bad: true } },
  }, true);
  assert.equal(result.coreSignals._context.customers, 1);
  assert.ok(result.coreDecision);
});


test("Goal Mode retains valid goals after workspace normalization", () => {
  const result = runCoreV1Decision({
    ...emptyWorkspace,
    goals: [{
      id: "synthetic-goal",
      createdAt: "2026-11-01T12:00:00.000Z",
      plan: {
        kind: "local-customers",
        baseline: 0,
        target: 10,
        deadline: "2026-12-31",
      },
    }],
  }, true, "en");
  assert.equal(result.goalMode?.plan?.kind, "local-customers");
  assert.equal(result.goalMode?.plan?.target, 10);
  assert.ok(result.goalMode?.outcome, "Goal outcome is preserved");
});

test("Malformed non-array goals cannot crash Core or create a false goal", () => {
  const result = runCoreV1Decision({
    ...emptyWorkspace,
    goals: { plan: { kind: "local-customers", target: 10 } },
  }, true, "en");
  assert.equal(result.goalMode, null);
});

test("sales goal measures paid revenue only and reports the real revenue gap", () => {
  const line = (unitPrice) => [{ quantity: 1, unitPrice }];
  const result = runCoreV1Decision({
    ...emptyWorkspace,
    invoices: [
      { id: "paid-1", type: "invoice", status: "paid", currency: "GBP", items: line(150), vatRate: 0 },
      { id: "open-1", type: "invoice", status: "sent", currency: "GBP", dueDate: "2099-01-01", items: line(500), vatRate: 0 },
    ],
    goals: [{
      id: "sales-goal",
      createdAt: "2026-11-01T12:00:00.000Z",
      plan: { kind: "sales", baseline: 100, target: 100, deadline: "2099-12-31" },
    }],
  }, true, "en");
  assert.equal(result.goalMode.outcome.current, 150);
  assert.equal(result.goalMode.outcome.target, 200);
  assert.equal(result.goalMode.outcome.progress, 50);
  const gap = result.opportunityRadar.find((finding) => finding.kind === "revenue-gap");
  assert.ok(gap, "revenue gap is reported while paid revenue is below target");
  assert.equal(gap.amount, 50);
});

test("sales goal reports no revenue gap when paid revenue reaches the target", () => {
  const result = runCoreV1Decision({
    ...emptyWorkspace,
    invoices: [
      { id: "paid-1", type: "invoice", status: "paid", currency: "GBP", items: [{ quantity: 1, unitPrice: 250 }], vatRate: 0 },
    ],
    goals: [{
      id: "sales-goal",
      createdAt: "2026-11-01T12:00:00.000Z",
      plan: { kind: "sales", baseline: 100, target: 100, deadline: "2099-12-31" },
    }],
  }, true, "en");
  assert.equal(result.goalMode.outcome.current, 250);
  assert.equal(result.goalMode.outcome.progress, 100);
  assert.equal(result.opportunityRadar.some((finding) => finding.kind === "revenue-gap"), false);
});
