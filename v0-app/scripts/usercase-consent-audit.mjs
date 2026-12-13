import assert from "node:assert/strict"
import fs from "node:fs"

const source = fs.readFileSync(new URL("../components/analytics-consent.tsx", import.meta.url), "utf8")
const consentSource = source.match(/function hasUsercaseConsent\(\) \{[\s\S]*?\n\}/)?.[0]
const loaderSource = source.match(/function enableUsercase\(\) \{[\s\S]*?\n\}/)?.[0]
assert.ok(consentSource, "Usercase consent check must exist")
assert.ok(loaderSource, "Usercase loader must exist")

const storage = new Map()
const appended = []
const window = { location: { pathname: "/" } }
const document = {
  head: { appendChild: script => appended.push(script) },
  createElement: () => ({}),
  getElementById: () => null,
}
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
}
const USERCASE_CONSENT_KEY = "hegeva:usercase-consent:v1"
const USERCASE_PROJECT_ID = "88ca5034-77a6-4857-b21e-497196904204"
const USERCASE_SCRIPT_ID = "hegeva-usercase"
const CLARITY_PUBLIC_PATHS = ["/", "/pricing", "/ai-for-small-business"]
const executableLoader = loaderSource.replace(/granted: boolean/g, "granted")
const check = new Function("window", "document", "localStorage", "USERCASE_CONSENT_KEY", "USERCASE_PROJECT_ID", "USERCASE_SCRIPT_ID", "CLARITY_PUBLIC_PATHS", `${consentSource}; ${executableLoader}; return enableUsercase`)(window, document, localStorage, USERCASE_CONSENT_KEY, USERCASE_PROJECT_ID, USERCASE_SCRIPT_ID, CLARITY_PUBLIC_PATHS)

check()
assert.equal(appended.length, 0, "Usercase must not load before consent")

localStorage.setItem(USERCASE_CONSENT_KEY, "granted")
check()
assert.equal(appended.length, 1, "Usercase must load after consent on an allowed public page")
assert.equal(appended[0].src, "https://app.usercase.io/plugin/1.0.1/eb-plugin-web.js")
assert.equal(window.Usercase.project, USERCASE_PROJECT_ID)
assert.equal(window.Usercase.requireConsent, true)
assert.equal(window.Usercase.consented, true)

window.location.pathname = "/account"
check()
assert.equal(window.Usercase.consented, false, "Usercase must stop on workspace pages")
assert.equal(appended.length, 1, "workspace navigation must not load a second script")

window.location.pathname = "/"
check()
assert.equal(window.Usercase.consented, true, "consented public navigation may resume collection")
assert.equal(appended.length, 1, "returning to a public page must not duplicate the script")

localStorage.setItem(USERCASE_CONSENT_KEY, "denied")
check()
assert.equal(window.Usercase.consented, false, "withdrawal must stop Usercase")

console.log("Usercase consent audit passed: gated load, public-page scope, no duplicate script, withdrawal")

