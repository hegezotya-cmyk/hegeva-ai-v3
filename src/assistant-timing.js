// Settle credits before the browser deadline; hold concurrency until then.
export const ADVANCED_ASSISTANT_TIMING = Object.freeze({ providerMs: 45_000, leaseMs: 65_000 })
export const assistantLeaseTimeout = tier => tier === "advanced" ? ADVANCED_ASSISTANT_TIMING.leaseMs : 35_000

export function assistantTimeoutResponse(error, operationId) {
  if (error?.name !== "HEGEVA_AI_TIMEOUT" || error?.creditsRefunded !== true) return null
  return Response.json({ error: "Assistant response timed out. Reserved credits were returned.", code: "ASSISTANT_TIMEOUT", creditsRefunded: true, assistantOperationId: operationId }, { status: 504, headers: { "Cache-Control": "no-store" } })
}

const PROVIDER_REASON_MESSAGES = {
  "timeout": "The assistant took too long to respond. Reserved credits were returned.",
  "provider-disabled": "The assistant provider is currently disabled. Reserved credits were returned.",
  "provider-input-too-large": "The request was too large for the assistant. Reserved credits were returned.",
  "missing-response": "The assistant returned an empty response. Reserved credits were returned.",
  "ungrounded-response": "The assistant response could not be verified. Reserved credits were returned.",
  "provider-failure": "The assistant provider encountered an error. Reserved credits were returned.",
  "invalid-projection": "The assistant request could not be processed. Reserved credits were returned.",
};

export function assistantRefundedFailureResponse(error, operationId) {
  const timeout = assistantTimeoutResponse(error, operationId)
  if (timeout) return timeout
  if (error?.name !== "HEGEVA_PROVIDER_UNAVAILABLE" || error?.creditsRefunded !== true) return null
  const providerReason = typeof error?.providerReason === "string" ? error.providerReason : null;
  const message = (providerReason && PROVIDER_REASON_MESSAGES[providerReason]) || "Assistant could not complete the answer. Reserved credits were returned.";
  return Response.json({ error: message, code: "ASSISTANT_REQUEST_FAILED", ...(providerReason ? { reason: providerReason } : {}), ...(Array.isArray(error?.providerIssues) && error.providerIssues.length ? { issues: error.providerIssues } : {}), creditsRefunded: true, assistantOperationId: operationId }, { status: 502, headers: { "Cache-Control": "no-store" } })
}
