// Local server contract test for the real Worker handler:
// GET /api/chat/operation and the early state answers of POST /api/chat.
// Uses an in-memory SQLite D1 mock, fake auth and a provider that must not run.
// No production database and no real provider call.
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createRequestHandler } from "../../src/index.js"
import { startAssistantOperation, finishAssistantOperation, saveAssistantOperationResult } from "../../src/assistant-quota.js"

const root = new URL("../../", import.meta.url)
const migrations = ["0009_assistant_ai_usage.sql", "0022_assistant_usage_settlement.sql", "0026_assistant_topup_credits.sql", "0028_assistant_topup_purchase_lots.sql", "0030_assistant_weighted_credits.sql", "0032_assistant_operation_results.sql", "0033_assistant_provider_reason.sql"]
  .map((name) => readFileSync(new URL(`migrations/${name}`, root), "utf8"))

const period = new Date().toISOString().slice(0, 7)
const OWNER = "owner-user"
const OTHER = "other-user"
const ANSWER = "Hétfőn válassz célcsoportot. Kedden készíts ajánlatot."

function makeDatabase() {
  const dir = mkdtempSync(join(tmpdir(), "hegeva-operation-route-"))
  const db = new DatabaseSync(join(dir, "local.sqlite"))
  const DB = {
    prepare(sql) {
      return { sql, bind(...values) {
        const statement = db.prepare(sql)
        return {
          sql,
          values,
          async run() { const result = statement.run(...values); return { meta: { changes: Number(result.changes) } } },
          async first() { return statement.get(...values) || null },
          async all() { return { results: statement.all(...values) } },
        }
      } }
    },
    async batch(statements) {
      db.exec("BEGIN IMMEDIATE")
      try {
        const results = statements.map(({ sql, values }) => {
          const result = db.prepare(sql).run(...values)
          return { meta: { changes: Number(result.changes) } }
        })
        db.exec("COMMIT")
        return results
      } catch (error) { db.exec("ROLLBACK"); throw error }
    },
    _db: db,
  }
  db.exec("CREATE TABLE ai_usage (userId TEXT NOT NULL, period TEXT NOT NULL, aiMessages INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, PRIMARY KEY(userId, period));")
  for (const sql of migrations) db.exec(sql)
  return { DB, close() { db.close(); rmSync(dir, { recursive: true, force: true }) } }
}

async function main() {
  const database = makeDatabase()
  try {
    let providerCalls = 0
    const env = {
      DB: database.DB,
      AI_PROVIDER_ENABLED: "enabled",
      AI_GLOBAL_KILL_SWITCH: "disabled",
      AI_PUBLIC_ASSISTANT_ENABLED: "enabled",
      AI: { async run() { providerCalls += 1; throw new Error("provider must not be called") } },
    }
    let currentUser = { id: OWNER }
    const handler = createRequestHandler({ getLoggedInUserFn: async () => currentUser })
    const call = (path, { method = "GET", body, userId = OWNER } = {}) => {
      currentUser = userId ? { id: userId } : null
      return handler.fetch(new Request("https://example.test" + path, {
        method,
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }), env, {})
    }
    const getOperation = (operationId, userId) => call(`/api/chat/operation?operationId=${encodeURIComponent(operationId)}`, { userId })
    const postChat = (operationId, userId) => call("/api/chat", { method: "POST", userId, body: { message: "Tervezd meg a következő hetet.", history: [], language: "hu", mode: "general", tier: "advanced", assistantOperationId: operationId } })
    const aiMessages = (userId = OWNER) => Number(database.DB._db.prepare("SELECT aiMessages FROM assistant_ai_usage WHERE userId=? AND period=?").get(userId, period)?.aiMessages || 0)
    const createOperation = async () => {
      const operationId = crypto.randomUUID()
      const started = await startAssistantOperation(env, { operationId, userId: OWNER, workspaceId: OWNER, period, planLimit: 300, plan: "premium", provider: "workers-ai", model: "@cf/meta/llama-3.1-8b-instruct-fast", creditCost: 8 })
      assert.equal(started.reserved, true, "local operation must reserve")
      return operationId
    }
    const expectSameForGetAndPost = async (operationId, status, expected, message) => {
      const before = aiMessages()
      const getResponse = await getOperation(operationId)
      const getBody = await getResponse.json()
      assert.equal(getResponse.status, status, `GET: ${message}`)
      assert.equal(getResponse.headers.get("cache-control"), "no-store", `GET cache header: ${message}`)
      for (const [key, value] of Object.entries(expected)) assert.deepEqual(getBody[key], value, `GET ${key}: ${message}`)
      if (expected.response === undefined) assert.equal(getBody.response, undefined, `GET must not leak an answer: ${message}`)
      const postResponse = await postChat(operationId)
      const postBody = await postResponse.json()
      assert.equal(postResponse.status, status, `POST: ${message}`)
      assert.deepEqual(postBody, getBody, `POST early state must equal GET state: ${message}`)
      assert.equal(aiMessages(), before, `no extra charge: ${message}`)
    }

    // Auth and validation on GET /api/chat/operation
    assert.equal((await getOperation(crypto.randomUUID(), null)).status, 401, "unauthenticated lookup is rejected")
    const invalid = await call("/api/chat/operation?operationId=not-a-uuid")
    assert.equal(invalid.status, 400)
    assert.equal((await invalid.json()).code, "INVALID_ASSISTANT_OPERATION")
    assert.equal(invalid.headers.get("cache-control"), "no-store")
    const method = await call("/api/chat/operation", { method: "POST" })
    assert.equal(method.status, 405)
    const unknownId = crypto.randomUUID()
    const unknown = await getOperation(unknownId)
    assert.equal(unknown.status, 404)
    assert.deepEqual(await unknown.json(), { error: "Assistant operation not found.", code: "ASSISTANT_OPERATION_NOT_FOUND", assistantOperationId: unknownId })
    // POST with an unknown ID is a new request: the early state branch ignores it
    // and the request continues into the normal chat path (no state answer here).
    const unknownBefore = aiMessages()
    const unknownPost = await postChat(unknownId)
    const unknownPostBody = await unknownPost.json()
    assert.notEqual(unknownPost.status, 200)
    assert.notEqual(unknownPost.status, 202)
    assert.equal(unknownPostBody.state, undefined, "unknown operation must not get a state answer on POST")
    assert.equal(aiMessages(), unknownBefore, "unknown operation must not charge the owner")

    // 202 pending
    const pendingId = await createOperation()
    await expectSameForGetAndPost(pendingId, 202, { state: "pending", assistantOperationId: pendingId }, "pending operation")

    // 200 succeeded with the stored answer
    const succeededId = await createOperation()
    await finishAssistantOperation(env, { operationId: succeededId, status: "succeeded" })
    const saved = await saveAssistantOperationResult(env, { operationId: succeededId, response: ANSWER })
    assert.equal(saved.saved, true)
    await expectSameForGetAndPost(succeededId, 200, { state: "succeeded", response: ANSWER, assistantOperationId: succeededId }, "succeeded operation")

    // 502 failed with confirmed refund
    const failedId = await createOperation()
    await finishAssistantOperation(env, { operationId: failedId, status: "failed", httpStatus: 502 })
    await expectSameForGetAndPost(failedId, 502, { state: "failed", code: "ASSISTANT_REQUEST_FAILED", creditsRefunded: true, assistantOperationId: failedId }, "failed operation")

    // 504 timed out with confirmed refund
    const timeoutId = await createOperation()
    await finishAssistantOperation(env, { operationId: timeoutId, status: "timed_out", httpStatus: 504 })
    await expectSameForGetAndPost(timeoutId, 504, { state: "timed_out", code: "ASSISTANT_TIMEOUT", creditsRefunded: true, assistantOperationId: timeoutId }, "timed out operation")

    // Another user cannot read the operation, neither with GET nor with POST
    const foreignGet = await getOperation(succeededId, OTHER)
    assert.equal(foreignGet.status, 404, "foreign operation is hidden on GET")
    const foreignPost = await postChat(succeededId, OTHER)
    const foreignPostBody = await foreignPost.json()
    assert.equal(foreignPostBody.state, undefined, "foreign operation must not get a state answer on POST")
    assert.equal(foreignPostBody.response, undefined, "foreign operation answer must not leak on POST")
    assert.equal(aiMessages(OTHER), 0, "foreign POST must not charge the other user")

    // An expired stored answer is not returned again
    const expiredId = await createOperation()
    await finishAssistantOperation(env, { operationId: expiredId, status: "succeeded" })
    database.DB._db.prepare("INSERT OR REPLACE INTO assistant_operation_results(operationId,response,expiresAt) VALUES (?,?,?)").run(expiredId, ANSWER, new Date(Date.now() - 1000).toISOString())
    const expired = await getOperation(expiredId)
    assert.equal(expired.status, 409, "expired answer is not served")
    const expiredBody = await expired.json()
    assert.equal(expiredBody.code, "ASSISTANT_OPERATION_RESULT_UNAVAILABLE")
    assert.equal(expiredBody.response, undefined)

    // A new write removes expired result rows
    const sweepId = await createOperation()
    await saveAssistantOperationResult(env, { operationId: sweepId, response: ANSWER })
    assert.equal(database.DB._db.prepare("SELECT COUNT(*) AS count FROM assistant_operation_results WHERE operationId=?").get(expiredId).count, 0, "expired answer row is removed on write")
    assert.equal(database.DB._db.prepare("SELECT COUNT(*) AS count FROM assistant_operation_results WHERE operationId=?").get(sweepId).count, 1, "fresh answer row is kept")

    assert.equal(providerCalls, 0, "no provider call during operation state lookups")
    console.log("Assistant operation route contract PASS: GET /api/chat/operation and early POST /api/chat answers verified for 202, 200, 504, 502, 404 and 400, with ownership and no extra charge")
  } finally {
    database.close()
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 })
