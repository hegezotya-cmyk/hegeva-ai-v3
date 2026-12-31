// Local browser test: reload the Assistant page while an Answer is pending.
// Checks: (1) the "thinking" state is not stuck after reload, (2) no credits are lost.
// The mock server behaves like the production Worker: the pending operation keeps its
// identity, the reloaded page collects the answer of the existing operation, and a
// resend of the same pending message returns the state of the existing operation.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.TEST_BASE_URL || 'http://localhost:3021'
const QUESTION = 'Tervezd meg a következő hét teendőit.'
const QUESTION2 = 'Tervezd meg a következő hónap teendőit.'
const ANSWER = 'Hétfőn válassz célcsoportot. Kedden készíts ajánlatot. Pénteken értékeld a válaszokat.'
const ANSWER2 = 'Első héten tervezz. Második héten készíts ajánlatot. Harmadik héten értékeld az eredményt.'
const QUESTION3 = 'Gyors újratöltés: mennyi 3+5?'
const ANSWER3 = 'Nyolc.'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
;(async () => {
  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext()
    await context.addInitScript(() => { localStorage.setItem('hegeva.locale', 'hu'); localStorage.setItem('hegeva:analytics-consent:v1', 'denied') })
    let used = 0
    const requests = []
    const operations = new Map()
    const gates = []
    const workspace = {}
    const workspacePuts = []
    const historyData = []
    const result = { base }
    await context.route('**/api/**', async (route) => {
      const req = route.request(), url = new URL(req.url()), path = url.pathname
      const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
      if (path.includes('get-session')) return reply({ session: { id: 's', userId: 'fixture', token: 'fixture', expiresAt: '2099-01-01' }, user: { id: 'fixture', email: 'synthetic@example.invalid', name: 'Synthetic', emailVerified: true } })
      if (path === '/api/plan/status') return reply({ plan: 'premium', aiMessages: used, aiLimit: 300, aiRemaining: 300 - used, assistantTopUpCredits: 0 })
      if (path === '/api/ai/status') return reply({ providerEnabled: true, globalKillSwitch: false, assistantEnabled: true, advancedAssistantEnabled: true })
      if (path.startsWith('/api/workspace/')) {
        const type = decodeURIComponent(path.slice('/api/workspace/'.length))
        if (req.method() === 'PUT') { workspacePuts.push(type); const body = req.postDataJSON(); workspace[type] = Array.isArray(body?.data) ? body.data : []; if (type === 'assistant_history') historyData.push(workspace[type]); return reply({ ok: true }) }
        return reply({ data: workspace[type] || [] })
      }
      if (path === '/api/chat/operation') {
        const id = url.searchParams.get('operationId')
        const op = operations.get(id)
        if (!op) return reply({ error: 'Assistant operation not found.', code: 'ASSISTANT_OPERATION_NOT_FOUND', assistantOperationId: id }, 404)
        if (op.state === 'pending') return reply({ state: 'pending', assistantOperationId: id }, 202)
        if (op.state === 'succeeded') return reply({ state: 'succeeded', response: op.answer, assistantOperationId: id })
        return reply({ error: 'Assistant could not complete the answer. Reserved credits were returned.', code: 'ASSISTANT_REQUEST_FAILED', creditsRefunded: true, state: op.state, assistantOperationId: id }, 502)
      }
      if (path === '/api/chat') {
        const body = req.postDataJSON(); requests.push(body)
        const id = body.assistantOperationId
        const existing = operations.get(id)
        if (existing) {
          if (existing.state === 'pending') return reply({ state: 'pending', assistantOperationId: id }, 202)
          if (existing.state === 'succeeded') return reply({ state: 'succeeded', response: existing.answer, assistantOperationId: id })
          return reply({ error: 'Assistant could not complete the answer. Reserved credits were returned.', code: 'ASSISTANT_REQUEST_FAILED', creditsRefunded: true, state: existing.state, assistantOperationId: id }, 502)
        }
        const op = { state: 'pending', answer: null }
        op.gate = new Promise((resolve) => gates.push(resolve))
        operations.set(id, op)
        await op.gate
        used += 8 // the server settles and charges its credits, also when the browser is gone
        op.answer = body.message === QUESTION ? ANSWER : body.message === QUESTION2 ? ANSWER2 : ANSWER3
        op.state = 'succeeded'
        try { await reply({ response: op.answer, assistantOperationId: id }) } catch { /* page reloaded, the answer cannot be delivered to the first request */ }
        return
      }
      return reply({ ok: true })
    })
    const page = await context.newPage()
    const ready = async () => { await page.getByRole('radio', { name: /Advanced/ }).waitFor({ timeout: 15000 }) }
    const modelLine = async () => page.locator('.partner-state').innerText()
    const historyPuts = () => workspacePuts.filter((type) => type === 'assistant_history').length
    const waitForHistoryPut = async (before) => {
      for (let i = 0; i < 40 && historyPuts() === before; i += 1) await sleep(100)
      assert.ok(historyPuts() > before, 'the user message was saved to history before the reload')
    }

    await page.goto(base + '/assistant')
    const advanced = page.getByRole('radio', { name: /Advanced/ }); await advanced.waitFor({ timeout: 15000 }); await advanced.check()
    const message = page.getByRole('textbox')
    await message.fill(QUESTION)
    await page.getByRole('button', { name: 'Küldés', exact: true }).click()
    await page.locator('.partner-thinking').waitFor({ timeout: 10000 })
    assert.equal(requests.length, 1, 'one chat request sent')
    const firstOperationId = requests[0].assistantOperationId
    await waitForHistoryPut(0)

    // The user reloads the page while the answer is still pending.
    await page.reload({ waitUntil: 'domcontentloaded' })
    await ready(); await sleep(600)
    const thinkingAfterReload = await page.locator('.partner-thinking').count()
    const alertTextsAfterReload = (await page.getByRole('alert').allInnerTexts()).map((text) => text.trim()).filter(Boolean) // empty alert nodes are framework live regions
    const questionVisibleAfterReload = await page.getByText(QUESTION).count()
    result.afterReload = { thinkingAfterReload, alertTextsAfterReload, questionVisibleAfterReload, usageAfterReload: await modelLine() }
    assert.equal(thinkingAfterReload, 0, 'the thinking state must not stay on screen after reload')
    assert.deepEqual(alertTextsAfterReload, [], 'reload must not leave an error alert on screen')
    assert.ok(questionVisibleAfterReload > 0, 'the question stays visible after reload')

    // The server operation finishes and charges 8 credits. The reloaded page must
    // collect the stored answer of the same operation, without a second charge.
    gates[0]()
    await sleep(150)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await ready()
    await page.getByText(/Hétfőn válassz célcsoportot/).waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('.partner-state')?.innerText.includes('8/300'), null, { timeout: 10000 })
    result.restored = {
      usage: await modelLine(),
      charged: used,
      answerShown: (await page.getByText(/Hétfőn válassz célcsoportot/).count()) > 0,
      requests: requests.length,
      thinking: await page.locator('.partner-thinking').count(),
    }
    assert.equal(used, 8, 'the restored answer must cost 8 credits once, got ' + used)
    assert.equal(requests.length, 1, 'the restored answer must not send a new chat request')
    assert.equal(result.restored.thinking, 0, 'the thinking state must stay off after the answer is restored')

    // The user sends a new message, reloads while it is pending, then sends the same
    // message again. The retry must keep the pending operation identity and the server
    // returns the existing operation state, so the answer costs no extra credits.
    const historyBeforeSecond = historyPuts()
    await message.fill(QUESTION2)
    await page.getByRole('button', { name: 'Küldés', exact: true }).click()
    await page.locator('.partner-thinking').waitFor({ timeout: 10000 })
    assert.equal(requests.length, 2, 'second chat request sent')
    const secondOperationId = requests[1].assistantOperationId
    assert.notEqual(secondOperationId, firstOperationId, 'a new message needs a new operation identity')
    await waitForHistoryPut(historyBeforeSecond)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await ready(); await sleep(300)
    assert.equal(await page.locator('.partner-thinking').count(), 0, 'no stuck thinking state after the second reload')
    const questionCountAfterReload = await page.getByText(QUESTION2, { exact: true }).count()
    assert.equal(questionCountAfterReload, 1, 'the question appears once after the reload')
    await message.fill(QUESTION2)
    await page.getByRole('button', { name: 'Küldés', exact: true }).click()
    for (let i = 0; i < 40 && requests.length < 3; i += 1) await sleep(50)
    assert.equal(requests.length, 3, 'resend after reload reaches the server')
    const resendOperationId = requests[2].assistantOperationId
    result.resendKeptOperationId = resendOperationId === secondOperationId
    assert.equal(resendOperationId, secondOperationId, 'resend after reload must keep the pending operation identity')
    gates[1]()
    await page.getByText(/Első héten tervezz/).waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('.partner-state')?.innerText.includes('16/300'), null, { timeout: 10000 })
    const thinkingAtEnd = await page.locator('.partner-thinking').count()
    assert.equal(thinkingAtEnd, 0, 'the thinking state must clear when the answer arrives')
    const questionCountAfterResend = await page.getByText(QUESTION2, { exact: true }).count()
    result.duplicateCharge = { usage: await modelLine(), charged: used, newOperationId: resendOperationId !== secondOperationId, questionCountAfterResend }
    assert.equal(questionCountAfterResend, 1, 'the resend must not add a second copy of the question, got ' + questionCountAfterResend)
    // A very fast reload, before the 500 ms debounced history save, must still keep
    // the pending question in the cloud history, followed by the restored answer.
    const historyEntriesBeforeFast = historyData.length
    await message.fill(QUESTION3)
    await page.getByRole('button', { name: 'Küldés', exact: true }).click()
    await page.locator('.partner-thinking').waitFor({ timeout: 10000 })
    for (let i = 0; i < 40 && requests.length < 4; i += 1) await sleep(25)
    assert.equal(requests.length, 4, 'third chat request sent')
    await page.waitForFunction((question) => {
      const raw = sessionStorage.getItem('hegeva:assistant-pending-operation')
      return !!raw && JSON.parse(raw).message === question
    }, QUESTION3, { timeout: 10000 })
    assert.equal(historyData.some((items) => items.some((item) => item.content === QUESTION3)), false, 'the question must not be saved before the fast reload')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await ready(); await sleep(200)
    assert.equal(await page.locator('.partner-thinking').count(), 0, 'no stuck thinking state after the fast reload')
    gates[2]()
    await page.getByText(ANSWER3).waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('.partner-state')?.innerText.includes('24/300'), null, { timeout: 10000 })
    for (let i = 0; i < 60; i += 1) {
      const entries = historyData.slice(historyEntriesBeforeFast)
      const latest = entries[entries.length - 1] || []
      if (latest.length >= 2 && latest[latest.length - 2].content === QUESTION3 && latest[latest.length - 1].content === ANSWER3) break
      await sleep(100)
    }
    const fastReloadHistory = historyData[historyData.length - 1] || []
    result.fastReload = {
      usage: await modelLine(),
      charged: used,
      questionCount: await page.getByText(QUESTION3, { exact: true }).count(),
      tail: fastReloadHistory.slice(-2).map((item) => ({ role: item.role, content: item.content })),
    }
    assert.equal(result.fastReload.questionCount, 1, 'the question appears once after the fast reload')
    assert.deepEqual(result.fastReload.tail, [{ role: 'user', content: QUESTION3 }, { role: 'assistant', content: ANSWER3 }], 'cloud history must keep the question before the restored answer')
    console.log('OBSERVATIONS ' + JSON.stringify(result))
    assert.equal(used, 24, 'NO CREDIT LOSS: three delivered answers cost 8 credits each, got ' + used)
    assert.equal(requests.length, 4, 'the pending operation must not start a new provider request')
    console.log('Assistant reload reliability PASS: no stuck thinking state, no lost credits, pending operation identity kept across reload')
  } finally { await browser.close() }
})().catch((error) => { console.error('Assistant reload reliability FAIL:', error.message); process.exitCode = 1 })
