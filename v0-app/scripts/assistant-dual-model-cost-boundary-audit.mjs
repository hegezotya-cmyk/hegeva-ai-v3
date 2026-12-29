import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import {
  ASSISTANT_MODEL_TIERS,
  resolveAssistantModelTier,
  boundAssistantProviderPayload,
} from "../../src/cloudflare-ai-provider.js"
import { readAssistantDailyAdmissionConfig, reserveAssistantDailyAdmission, settleAssistantDailyAdmission, releaseAssistantDailyAdmission } from "../../src/assistant-daily-admission.js"

const indexSource = fs.readFileSync(new URL("../../src/index.js", import.meta.url), "utf8")
const uiSource = fs.readFileSync(new URL("../components/assistant/assistant-chat.tsx", import.meta.url), "utf8")

assert.equal(ASSISTANT_MODEL_TIERS.standard.model, "@cf/ibm-granite/granite-4.0-h-micro")
assert.equal(ASSISTANT_MODEL_TIERS.advanced.model, "@cf/openai/gpt-oss-120b")

assert.equal(resolveAssistantModelTier({ tier: undefined, plan: "basic", env: {} }).ok, true)
assert.equal(resolveAssistantModelTier({ tier: "advanced", plan: "basic", env: { AI_ADVANCED_ASSISTANT_CREDIT_COST: "8" } }).reason, "advanced-plan-required")
assert.equal(resolveAssistantModelTier({ tier: "advanced", plan: "premium", env: {} }).reason, "advanced-credit-cost-unconfigured")
assert.equal(resolveAssistantModelTier({ tier: "advanced", plan: "pro", env: {} }).reason, "advanced-credit-cost-unconfigured")
assert.equal(resolveAssistantModelTier({ tier: "advanced", plan: "premium", env: { AI_ADVANCED_ASSISTANT_CREDIT_COST: "8" } }).ok, true)
assert.equal(resolveAssistantModelTier({ tier: "advanced", plan: "pro", env: { AI_ADVANCED_ASSISTANT_CREDIT_COST: "8" } }).ok, true)
assert.equal(resolveAssistantModelTier({ tier: "@cf/openai/gpt-oss-120b", plan: "pro", env: { AI_ADVANCED_ASSISTANT_CREDIT_COST: "8" } }).reason, "invalid-tier")

const standard = resolveAssistantModelTier({ tier: "standard", plan: "basic", env: {} })
const payload = boundAssistantProviderPayload(standard.tier, {
  operation: "assistant",
  locale: "en",
  prompt: "hello",
})
assert.equal(payload.ok, true)
assert.equal(payload.request.model, ASSISTANT_MODEL_TIERS.standard.model)
assert.equal(payload.request.max_tokens, ASSISTANT_MODEL_TIERS.standard.maxOutputTokens)
assert.equal(payload.reservation.neurons, ASSISTANT_MODEL_TIERS.standard.maxRequestNeurons)
assert.equal(payload.reservation.usd.toFixed(8), "0.00009216")
const advanced = resolveAssistantModelTier({ tier: "advanced", plan: "premium", env: { AI_ADVANCED_ASSISTANT_CREDIT_COST: "8" } })
assert.equal(advanced.tier.reservation.neurons, ASSISTANT_MODEL_TIERS.advanced.maxRequestNeurons)
assert.equal(advanced.tier.reservation.usd.toFixed(8), "0.00296960")

const oversized = boundAssistantProviderPayload(standard.tier, {
  operation: "assistant",
  locale: "en",
  prompt: "a".repeat(ASSISTANT_MODEL_TIERS.standard.maxInputTokens * 8),
})
assert.equal(oversized.reason, "provider-input-too-large")

function adapter(db) {
  return { DB: {
    prepare(sql) { return { bind(...values) { return {
      async first() { return db.prepare(sql).get(...values) },
      async run() { const result = db.prepare(sql).run(...values); return { meta: { changes: Number(result.changes) } } },
    } } } },
    async batch(statements) {
      db.exec("BEGIN IMMEDIATE")
      try { const result = []; for (const statement of statements) result.push(await statement.run()); db.exec("COMMIT"); return result }
      catch (error) { db.exec("ROLLBACK"); throw error }
    },
  } }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hegeva-dual-model-"))
const db = new DatabaseSync(path.join(tmp, "daily.sqlite"))
try {
  db.exec(fs.readFileSync(path.resolve(import.meta.dirname, "../../migrations/0029_assistant_daily_model_admission.sql"), "utf8"))
  const env = adapter(db)
  const config = readAssistantDailyAdmissionConfig({ AI_DAILY_REQUEST_CEILING: "1", AI_DAILY_NEURON_CEILING: "26" })
  const one = await reserveAssistantDailyAdmission(env, { operationId: "11111111-1111-4111-8111-111111111111", day: "2026-09-24", tier: "standard", reservationNeurons: 26, config })
  assert.equal(one.reserved, true)
  const blocked = await reserveAssistantDailyAdmission(env, { operationId: "22222222-2222-4222-8222-222222222222", day: "2026-09-24", tier: "standard", reservationNeurons: 26, config })
  assert.equal(blocked.reason, "daily_capacity_exhausted")

  // A bounded runtime config increase must refresh the persisted cap without
  // clearing today's already reserved usage or weakening the neuron ceiling.
  const raisedConfig = readAssistantDailyAdmissionConfig({ AI_DAILY_REQUEST_CEILING: "2", AI_DAILY_NEURON_CEILING: "52" })
  const reopened = await reserveAssistantDailyAdmission(env, { operationId: "22222222-2222-4222-8222-222222222222", day: "2026-09-24", tier: "standard", reservationNeurons: 26, config: raisedConfig })
  assert.equal(reopened.reserved, true)
  const refreshedBucket = db.prepare("SELECT requestLimit, neuronLimit, reservedRequests, settledRequests, reservedNeurons, settledNeurons FROM assistant_daily_model_buckets WHERE day = ?").get("2026-09-24")
  assert.deepEqual({ ...refreshedBucket }, { requestLimit: 2, neuronLimit: 52, reservedRequests: 2, settledRequests: 0, reservedNeurons: 52, settledNeurons: 0 })
  const stillBlocked = await reserveAssistantDailyAdmission(env, { operationId: "33333333-3333-4333-8333-333333333333", day: "2026-09-24", tier: "standard", reservationNeurons: 26, config: raisedConfig })
  assert.equal(stillBlocked.reason, "daily_capacity_exhausted")

  assert.equal((await settleAssistantDailyAdmission(env, { operationId: one.operationId, actualNeurons: null })).settled, true)
  assert.equal((await settleAssistantDailyAdmission(env, { operationId: one.operationId, actualNeurons: null })).duplicate, true)
  const next = await reserveAssistantDailyAdmission(env, { operationId: "33333333-3333-4333-8333-333333333333", day: "2026-09-25", tier: "standard", reservationNeurons: 26, config })
  assert.equal(next.reserved, true)
  assert.equal((await releaseAssistantDailyAdmission(env, { operationId: next.operationId })).settled, true)

  // D1 reports total changes, so a reservation update with its bucket trigger reports 2.
  const d1Changes = (before) => Number(db.prepare("SELECT total_changes() AS n").get().n) - before
  const d1Env = { DB: {
    prepare(sql) { return { bind(...values) { return {
      async first() { return db.prepare(sql).get(...values) },
      async run() { const before = Number(db.prepare("SELECT total_changes() AS n").get().n); db.prepare(sql).run(...values); return { meta: { changes: d1Changes(before) } } },
    } } } },
    async batch(statements) {
      db.exec("BEGIN IMMEDIATE")
      try { const result = []; for (const statement of statements) result.push(await statement.run()); db.exec("COMMIT"); return result }
      catch (error) { db.exec("ROLLBACK"); throw error }
    },
  } }
  const d1Config = readAssistantDailyAdmissionConfig({ AI_DAILY_REQUEST_CEILING: "2", AI_DAILY_NEURON_CEILING: "271" })
  const d1Reserve = await reserveAssistantDailyAdmission(d1Env, { operationId: "66666666-6666-4666-8666-666666666666", day: "2026-09-27", tier: "advanced", reservationNeurons: 271, config: d1Config })
  assert.equal(d1Reserve.reserved, true)
  const d1Release = await releaseAssistantDailyAdmission(d1Env, { operationId: d1Reserve.operationId })
  assert.equal(d1Release.settled, true, "a trigger-counted release must count as settled")
  assert.equal(d1Release.duplicate, false)
  const d1SettleReserve = await reserveAssistantDailyAdmission(d1Env, { operationId: "77777777-7777-4777-8777-777777777777", day: "2026-09-28", tier: "advanced", reservationNeurons: 271, config: d1Config })
  assert.equal(d1SettleReserve.reserved, true)
  const d1Settle = await settleAssistantDailyAdmission(d1Env, { operationId: d1SettleReserve.operationId, actualNeurons: 100 })
  assert.equal(d1Settle.settled, true, "a trigger-counted settlement must count as settled")
  assert.equal(d1Settle.duplicate, false)
  const d1Bucket = db.prepare("SELECT reservedRequests, settledRequests, reservedNeurons, settledNeurons FROM assistant_daily_model_buckets WHERE day = ?").get("2026-09-28")
  assert.deepEqual({ ...d1Bucket }, { reservedRequests: 0, settledRequests: 1, reservedNeurons: 0, settledNeurons: 100 })

  const concurrentConfig = readAssistantDailyAdmissionConfig({ AI_DAILY_REQUEST_CEILING: "2", AI_DAILY_NEURON_CEILING: "271" })
  const concurrent = await Promise.all([
    reserveAssistantDailyAdmission(env, { operationId: "44444444-4444-4444-8444-444444444444", day: "2026-09-26", tier: "advanced", reservationNeurons: 271, config: concurrentConfig }),
    reserveAssistantDailyAdmission(env, { operationId: "55555555-5555-4555-8555-555555555555", day: "2026-09-26", tier: "standard", reservationNeurons: 26, config: concurrentConfig }),
  ])
  assert.equal(concurrent.filter((result) => result.reserved).length, 1, "neuron ceiling must atomically block concurrent tier reservations")
} finally { db.close(); fs.rmSync(tmp, { recursive: true, force: true }) }

assert.match(indexSource, /requestUnits: tier\.reservation\.neurons/, "global guard must reserve the selected tier's bounded neuron exposure")
assert.match(indexSource, /validateProviderInput:[\s\S]*?boundAssistantProviderPayload/, "payload bounds must be checked before customer funding")
assert.match(uiSource, /tier,/, "browser request may submit only the selected tier")
assert.doesNotMatch(uiSource, /@cf\//, "provider model identifiers must not be presented to normal users")
for (const locale of ["en", "hu", "de", "fr", "es"]) assert.match(uiSource, new RegExp(`${locale}:`), `missing ${locale} tier copy`)

console.log("ASSISTANT DUAL-MODEL COST BOUNDARY AUDIT: PASS")
