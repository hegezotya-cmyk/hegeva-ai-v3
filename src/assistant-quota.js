const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isAssistantOperationId(value) {
  return typeof value === "string" && UUID_V4.test(value)
}

export function isAssistantPlanLimit(value) {
  return Number.isInteger(value) && value > 0 && value <= 1_000_000
}

const PLANS = new Set(["basic", "premium", "pro"])
const PROVIDERS = new Set(["workers-ai"])
const SETTLEMENTS = Object.freeze({
  succeeded: { operationStatus: "succeeded", outcome: "success", quotaState: "finalized", defaultHttpStatus: 200 },
  failed: { operationStatus: "failed", outcome: "failure", quotaState: "refunded", defaultHttpStatus: 500 },
  timed_out: { operationStatus: "timed_out", outcome: "timeout", quotaState: "refunded", defaultHttpStatus: 500 },
  cancelled: { operationStatus: "failed", outcome: "cancelled", quotaState: "refunded", defaultHttpStatus: 500 },
})

function nullableCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function safeMetrics(metrics) {
  return {
    inputTokens: nullableCount(metrics?.inputTokens),
    outputTokens: nullableCount(metrics?.outputTokens),
    totalTokens: nullableCount(metrics?.totalTokens),
    neuronUsage: nullableCount(metrics?.neuronUsage),
  }
}

function iso(value) {
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

export async function startAssistantOperation(env, { operationId, userId, workspaceId, period, planLimit, plan, provider, model, creditCost = 1, now = new Date() }) {
  if (!isAssistantOperationId(operationId)) return { reserved: false, reason: "invalid_assistant_operation" }
  if (!isAssistantPlanLimit(planLimit)) return { reserved: false, reason: "invalid_assistant_plan_limit" }
  if (!userId || !workspaceId || !period || !PLANS.has(plan) || !PROVIDERS.has(provider) || typeof model !== "string" || !model || model.length > 160 || !Number.isSafeInteger(creditCost) || creditCost <= 0) return { reserved: false, reason: "invalid_assistant_operation_metadata" }
  const createdAt = iso(now)
  const operationExpiresAt = new Date(new Date(now).getTime() + 30 * 60_000).toISOString()
  const purgeAfter = new Date(new Date(now).getTime() + 90 * 24 * 60 * 60_000).toISOString()
  try {
    const operation = env.DB.prepare(`INSERT INTO assistant_operations (operationId,userId,period,planLimit,creditCost,reserved,status,providerReason,operationExpiresAt,purgeAfter,createdAt,updatedAt) VALUES (?1,?2,?3,?4,?5,0,'reserved',NULL,?6,?7,?8,?8)`).bind(operationId, userId, period, planLimit, creditCost, operationExpiresAt, purgeAfter, createdAt)
    const settlement = env.DB.prepare(`INSERT INTO assistant_usage_settlements (operationId,userId,workspaceId,plan,provider,model,elapsedMs,quotaSettlementState,createdAt,updatedAt) VALUES (?1,?2,?3,?4,?5,?6,0,'reserved',?7,?7)`).bind(operationId, userId, workspaceId, plan, provider, model, createdAt)
    await env.DB.batch([operation, settlement])
    return { reserved: true, duplicate: false, operationId, status: "reserved" }
  } catch (error) {
    const existing = await env.DB.prepare(`SELECT operationId,userId,period,planLimit,reserved,status,operationExpiresAt,purgeAfter FROM assistant_operations WHERE operationId = ?1 LIMIT 1`).bind(operationId).first()
    if (existing) {
      if (existing.userId !== userId || existing.period !== period) throw new Error("assistant operation ownership mismatch")
      if (new Date(existing.operationExpiresAt).getTime() <= new Date(now).getTime()) return { ...existing, reserved: false, duplicate: false, operationId: existing.operationId, reason: "expired_assistant_operation" }
      return { ...existing, reserved: false, duplicate: true, operationId: existing.operationId }
    }
    if (/assistant monthly quota unavailable/i.test(String(error?.message || error))) return { reserved: false, reason: "assistant_quota_unavailable" }
    throw error
  }
}

export async function finishAssistantOperation(env, { operationId, status, metrics = null, elapsedMs = metrics?.durationMs ?? 0, httpStatus, providerReason = null, now = new Date() }) {
  if (!isAssistantOperationId(operationId)) return { settled: false, reason: "invalid_assistant_operation" }
  const settlement = SETTLEMENTS[status]
  if (!settlement) return { settled: false, reason: "invalid_assistant_settlement" }
  const updatedAt = iso(now)
  const elapsed = Number.isSafeInteger(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 0
  const responseStatus = Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599 ? httpStatus : settlement.defaultHttpStatus
  const usage = safeMetrics(metrics)
  const normalizedProviderReason = typeof providerReason === "string" && providerReason.length > 0 ? providerReason : null
  const results = await env.DB.batch([
    env.DB.prepare(`UPDATE assistant_operations SET status = ?1, providerReason = ?2, updatedAt = ?3 WHERE operationId = ?4 AND status = 'reserved'`).bind(settlement.operationStatus, normalizedProviderReason, updatedAt, operationId),
    env.DB.prepare(`UPDATE assistant_usage_settlements
      SET inputTokens = ?1, outputTokens = ?2, totalTokens = ?3, neuronUsage = ?4,
          elapsedMs = ?5, httpStatus = ?6, outcome = ?7, quotaSettlementState = ?8, updatedAt = ?9
      WHERE operationId = ?10 AND quotaSettlementState = 'reserved'
        AND EXISTS (SELECT 1 FROM assistant_operations WHERE operationId = ?10 AND status = ?11)`)
      .bind(usage.inputTokens, usage.outputTokens, usage.totalTokens, usage.neuronUsage, elapsed, responseStatus, settlement.outcome, settlement.quotaState, updatedAt, operationId, settlement.operationStatus),
  ])
  // D1 reports sqlite3_total_changes(), which includes rows changed by refund triggers.
  const settled = Number(results?.[1]?.meta?.changes || 0) > 0
  return { settled, duplicate: !settled, quotaSettlementState: settled ? settlement.quotaState : undefined }
}

export async function readAssistantUsage(env, userId, period) {
  const row = await env.DB.prepare(`SELECT aiMessages FROM assistant_ai_usage WHERE userId = ?1 AND period = ?2 LIMIT 1`).bind(userId, period).first()
  return Number.isFinite(Number(row?.aiMessages)) ? Number(row.aiMessages) : 0
}

export async function saveAssistantOperationResult(env, { operationId, response, now = new Date() }) {
  if (!isAssistantOperationId(operationId) || typeof response !== "string" || !response) {
    return { saved: false, reason: "invalid_assistant_operation_result" }
  }
  const isoNow = iso(now)
  const expiresAt = new Date(new Date(isoNow).getTime() + 15 * 60_000).toISOString()
  try {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM assistant_operation_results WHERE expiresAt <= ?1`).bind(isoNow),
      env.DB.prepare(`INSERT OR REPLACE INTO assistant_operation_results (operationId,response,expiresAt) VALUES (?1,?2,?3)`).bind(operationId, response.slice(0, 20_000), expiresAt),
    ])
    return { saved: true }
  } catch {
    return { saved: false, reason: "assistant_operation_result_save_failed" }
  }
}

// Returns the current state of an existing operation owned by this user, or
// null when no active operation with this identity exists. The stored answer is
// returned only for a succeeded operation and only while it has not expired.
async function readAssistantOperation(env, { operationId, userId, now = new Date() }) {
  if (!isAssistantOperationId(operationId)) return null
  const operation = await env.DB.prepare(`SELECT userId,status,operationExpiresAt FROM assistant_operations WHERE operationId = ?1 AND userId = ?2 LIMIT 1`).bind(operationId, userId).first()
  if (!operation) return null
  if (operation.status === "reserved") {
    if (new Date(operation.operationExpiresAt).getTime() <= new Date(now).getTime()) return null
    return { state: "pending" }
  }
  if (operation.status === "succeeded") {
    const result = await env.DB.prepare(`SELECT response,expiresAt FROM assistant_operation_results WHERE operationId = ?1 LIMIT 1`).bind(operationId).first()
    const response = result && new Date(result.expiresAt).getTime() > new Date(now).getTime() ? String(result.response) : null
    return { state: "succeeded", response }
  }
  return { state: operation.status === "timed_out" ? "timed_out" : "failed" }
}

// Builds the canonical response for an existing operation, or null when the
// operation does not exist for this user.
export async function assistantOperationStateResponse(env, { operationId, userId }) {
  const found = await readAssistantOperation(env, { operationId, userId })
  if (!found) return null
  const headers = { "Cache-Control": "no-store" }
  if (found.state === "pending") {
    return Response.json({ state: "pending", assistantOperationId: operationId }, { status: 202, headers })
  }
  if (found.state === "succeeded") {
    if (!found.response) {
      return Response.json({ error: "This Assistant request was already received.", code: "ASSISTANT_OPERATION_RESULT_UNAVAILABLE", state: "succeeded", assistantOperationId: operationId }, { status: 409, headers })
    }
    return Response.json({ state: "succeeded", response: found.response, assistantOperationId: operationId }, { status: 200, headers })
  }
  if (found.state === "timed_out") {
    return Response.json({ error: "Assistant response timed out. Reserved credits were returned.", code: "ASSISTANT_TIMEOUT", creditsRefunded: true, state: "timed_out", assistantOperationId: operationId }, { status: 504, headers })
  }
  return Response.json({ error: "Assistant could not complete the answer. Reserved credits were returned.", code: "ASSISTANT_REQUEST_FAILED", creditsRefunded: true, state: "failed", assistantOperationId: operationId }, { status: 502, headers })
}
