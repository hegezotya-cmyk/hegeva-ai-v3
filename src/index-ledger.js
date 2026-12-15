import { deletedUserWebhookGuardEnabled, dispositionForDeletedTestUser } from "./stripe-deleted-user-webhook-disposition.js";
import * as Sentry from "@sentry/cloudflare";
import hegevaWorker, { emitMonitor } from "./index.js";
import { reconcileReferralRewardForUser, reverseApprovedReferralRewards } from "./referral-reward-review.js";
export { UserRateLimiter } from "./user-rate-limiter-do.js";

const STRIPE_WEBHOOK_BODY_LIMIT = 512 * 1024;

function requestTooLargeResponse() {
  return Response.json(
    { error: "Request body is too large." },
    {
      status: 413,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

async function readRawBodyWithinLimit(request, limit) {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const declaredBytes = Number(declared);
    if (!Number.isFinite(declaredBytes) || declaredBytes < 0 || declaredBytes > limit) return null;
  }
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function isStripeWebhookSecret(value) {
  return typeof value === "string" && value.startsWith("whsec_");
}

function hexToBytes(hex) {
  if (
    typeof hex !== "string" ||
    hex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(hex)
  ) {
    return null;
  }

  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqualBytes(a, b) {
  if (
    !(a instanceof Uint8Array) ||
    !(b instanceof Uint8Array) ||
    a.length !== b.length
  ) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function parseStripeSignatureHeader(header) {
  const result = { timestamp: null, v1: [] };
  if (typeof header !== "string") return result;

  for (const part of header.split(",")) {
    const [key, value] = part.trim().split("=");
    if (key === "t" && /^\d+$/.test(value || "")) {
      result.timestamp = Number(value);
    }
    if (key === "v1" && value) {
      result.v1.push(value);
    }
  }
  return result;
}

async function verifyStripeWebhookSignature(
  rawBodyBytes,
  signatureHeader,
  webhookSecret,
  toleranceSeconds = 300,
) {
  if (
    !(rawBodyBytes instanceof Uint8Array) ||
    !isStripeWebhookSecret(webhookSecret)
  ) {
    return false;
  }

  const parsed = parseStripeSignatureHeader(signatureHeader);
  if (!Number.isFinite(parsed.timestamp) || parsed.v1.length === 0) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - parsed.timestamp) > toleranceSeconds) {
    return false;
  }

  const encoder = new TextEncoder();
  const prefixBytes = encoder.encode(`${parsed.timestamp}.`);
  const signedPayload = new Uint8Array(prefixBytes.length + rawBodyBytes.length);
  signedPayload.set(prefixBytes, 0);
  signedPayload.set(rawBodyBytes, prefixBytes.length);

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, signedPayload),
  );

  for (const candidateHex of parsed.v1) {
    const candidateBytes = hexToBytes(candidateHex);
    if (candidateBytes && timingSafeEqualBytes(signature, candidateBytes)) {
      return true;
    }
  }

  return false;
}

function stripeEventTimeIso(event) {
  const seconds = Number(event?.created);
  if (Number.isFinite(seconds) && seconds > 0) {
    return new Date(seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function extractMetadata(eventType, object) {
  if (!object || typeof object !== "object") return {};

  if (
    eventType === "checkout.session.completed" ||
    eventType === "customer.subscription.updated" ||
    eventType === "customer.subscription.deleted"
  ) {
    return object.metadata || {};
  }

  if (
    eventType === "invoice.paid" ||
    eventType === "invoice.payment_failed"
  ) {
    return (
      object.parent?.subscription_details?.metadata ||
      object.subscription_details?.metadata ||
      {}
    );
  }

  return {};
}

function stripeObjectId(value, prefix) {
  return typeof value === "string" && value.startsWith(prefix)
    ? value.trim()
    : null;
}

function stripeSubscriptionId(eventType, object) {
  if (eventType.startsWith("customer.subscription.")) {
    return stripeObjectId(object?.id, "sub_");
  }

  return (
    stripeObjectId(object?.subscription, "sub_") ||
    stripeObjectId(object?.parent?.subscription_details?.subscription, "sub_")
  );
}

function getLedgerPaymentMode(env) {
  const mode = String(env.PAYMENT_MODE || "").trim().toLowerCase();
  return mode === "test" || mode === "live" ? mode : "";
}

function isLedgerStripeSecretForMode(value, mode) {
  return (
    typeof value === "string" &&
    ((mode === "test" && value.startsWith("sk_test_")) ||
      (mode === "live" && value.startsWith("sk_live_")))
  );
}

async function fetchStripeSubscriptionSnapshot(
  env,
  subscriptionId,
  expectedCustomerId
) {
  const paymentMode = getLedgerPaymentMode(env);
  const secretKey =
    typeof env.STRIPE_SECRET_KEY === "string"
      ? env.STRIPE_SECRET_KEY.trim()
      : "";

  if (
    !subscriptionId ||
    !paymentMode ||
    !isLedgerStripeSecretForMode(secretKey, paymentMode)
  ) {
    return null;
  }

  try {
    const response = await fetch(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );

    if (!response.ok) {
      console.error("HEGEVA_REQUEST_FAILURE", {
        reason: "stripe_subscription_hydration_http_failed",
        status: response.status,
      });
      return null;
    }

    const subscription = await response.json();

    const responseSubscriptionId = stripeObjectId(
      subscription?.id,
      "sub_"
    );
    const responseCustomerId = stripeObjectId(
      subscription?.customer,
      "cus_"
    );

    const modeMatches =
      (paymentMode === "live" && subscription?.livemode === true) ||
      (paymentMode === "test" && subscription?.livemode === false);

    if (
      responseSubscriptionId !== subscriptionId ||
      responseCustomerId !== expectedCustomerId ||
      !modeMatches
    ) {
      console.error("HEGEVA_REQUEST_FAILURE", {
        reason: "stripe_subscription_hydration_identity_mismatch",
        subscriptionMatch: responseSubscriptionId === subscriptionId,
        customerMatch: responseCustomerId === expectedCustomerId,
        modeMatch: modeMatches,
      });
      return null;
    }

    return subscription;
  } catch (error) {
    console.error("HEGEVA_REQUEST_FAILURE", {
      reason: "stripe_subscription_hydration_fetch_failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return null;
  }
}

async function syncStripeBillingIdentity(env, event, claim) {
  if (!claim?.userId) return;

  const object = event?.data?.object;
  const customerId = stripeObjectId(object?.customer, "cus_");
  if (!customerId) return;

  const subscriptionId = stripeSubscriptionId(
    claim.eventType,
    object
  );

  let status =
    claim.eventType.startsWith("customer.subscription.")
      ? String(object?.status || "").trim().toLowerCase() || null
      : null;

  let cancelAtPeriodEnd =
    object?.cancel_at_period_end === true ? 1 : 0;

  const directPeriodEndSeconds =
    Number(object?.current_period_end);

  let currentPeriodEnd =
    Number.isFinite(directPeriodEndSeconds) &&
    directPeriodEndSeconds > 0
      ? new Date(directPeriodEndSeconds * 1000).toISOString()
      : null;

  const shouldHydrateFromStripe =
    Boolean(subscriptionId) &&
    !status &&
    (
      claim.eventType === "checkout.session.completed" ||
      claim.eventType === "invoice.paid"
    );

  if (shouldHydrateFromStripe) {
    const subscription =
      await fetchStripeSubscriptionSnapshot(
        env,
        subscriptionId,
        customerId
      );

    if (subscription) {
      status =
        String(subscription.status || "")
          .trim()
          .toLowerCase() || null;

      cancelAtPeriodEnd =
        subscription.cancel_at_period_end === true ? 1 : 0;
      const itemPeriodEnds = Array.isArray(subscription?.items?.data)
        ? subscription.items.data
            .map((item) => Number(item?.current_period_end))
            .filter((value) => Number.isFinite(value) && value > 0)
        : [];

      const hydratedPeriodEndSeconds =
        itemPeriodEnds.length > 0
          ? Math.min(...itemPeriodEnds)
          : Number(subscription.current_period_end);

      currentPeriodEnd =
        Number.isFinite(hydratedPeriodEndSeconds) &&
        hydratedPeriodEndSeconds > 0
          ? new Date(
              hydratedPeriodEndSeconds * 1000
            ).toISOString()
          : currentPeriodEnd;
    }
  }

  const now = new Date().toISOString();

  await env.DB.prepare(`
    INSERT INTO stripe_customers (
      userId,
      stripeCustomerId,
      stripeSubscriptionId,
      subscriptionStatus,
      cancelAtPeriodEnd,
      currentPeriodEnd,
      createdAt,
      updatedAt
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
    ON CONFLICT(userId) DO UPDATE SET
      stripeCustomerId = excluded.stripeCustomerId,
      stripeSubscriptionId = COALESCE(
        excluded.stripeSubscriptionId,
        stripe_customers.stripeSubscriptionId
      ),
      subscriptionStatus = COALESCE(
        excluded.subscriptionStatus,
        stripe_customers.subscriptionStatus
      ),
      cancelAtPeriodEnd = CASE
        WHEN excluded.subscriptionStatus IS NULL
          THEN stripe_customers.cancelAtPeriodEnd
        ELSE excluded.cancelAtPeriodEnd
      END,
      currentPeriodEnd = COALESCE(
        excluded.currentPeriodEnd,
        stripe_customers.currentPeriodEnd
      ),
      updatedAt = excluded.updatedAt
  `).bind(
    claim.userId,
    customerId,
    subscriptionId,
    status,
    cancelAtPeriodEnd,
    currentPeriodEnd,
    now
  ).run();
}

async function claimStripeEvent(env, event) {
  const eventId = typeof event?.id === "string" ? event.id.trim() : "";
  const eventType = typeof event?.type === "string" ? event.type.trim() : "";

  if (!eventId || !eventType) {
    return { claimed: false, invalid: true };
  }

  const object = event.data?.object;
  const metadata = extractMetadata(eventType, object);
  const userId =
    typeof metadata?.userId === "string" ? metadata.userId.trim() : null;
  const plan =
    typeof metadata?.hegevaPlan === "string"
      ? metadata.hegevaPlan.trim().toLowerCase()
      : null;
  const eventCreatedAt = stripeEventTimeIso(event);

  const result = await env.DB
    .prepare(`
      INSERT INTO stripe_webhook_events (
        eventId,
        eventType,
        userId,
        plan,
        eventCreatedAt,
        processedAt,
        outcome
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'ignored')
      ON CONFLICT(eventId) DO NOTHING
    `)
    .bind(
      eventId,
      eventType,
      userId,
      plan,
      eventCreatedAt,
      new Date().toISOString(),
    )
    .run();

  const changes = Number(result?.meta?.changes || 0);
  return {
    claimed: changes > 0,
    invalid: false,
    eventId,
    eventType,
    userId,
    plan,
    eventCreatedAt,
  };
}

async function hasNewerAppliedStripeEvent(env, claim) {
  if (!claim?.userId || !claim?.eventCreatedAt) return false;

  const row = await env.DB
    .prepare(`
      SELECT eventId
      FROM stripe_webhook_events
      WHERE userId = ?1
        AND outcome = 'applied'
        AND eventCreatedAt > ?2
      ORDER BY eventCreatedAt DESC
      LIMIT 1
    `)
    .bind(claim.userId, claim.eventCreatedAt)
    .first();

  return Boolean(row?.eventId);
}

async function finalizeStripeEvent(env, eventId, responseData) {
  const outcome =
    responseData?.entitlementChanged === true && responseData?.ignored !== true
      ? "applied"
      : "ignored";

  await env.DB
    .prepare(`
      UPDATE stripe_webhook_events
      SET outcome = ?1,
          processedAt = ?2
      WHERE eventId = ?3
    `)
    .bind(outcome, new Date().toISOString(), eventId)
    .run();
}

async function releaseStripeEvent(env, eventId) {
  await env.DB
    .prepare(`DELETE FROM stripe_webhook_events WHERE eventId = ?1`)
    .bind(eventId)
    .run();
}

async function reconcileTestPrice(env, event, claim) {
  if (getLedgerPaymentMode(env) !== "test" || event.livemode !== false ||
      !["customer.subscription.updated", "invoice.paid"].includes(claim.eventType)) return null;
  const obj = event.data.object;
  if (claim.eventType === "customer.subscription.updated" && obj.status !== "active") return null;
  const sub = stripeSubscriptionId(claim.eventType, obj);
  const customer = stripeObjectId(obj.customer, "cus_");
  if (!sub || !customer || !claim.userId) return null;
  const binding = await env.DB.prepare(
    "SELECT stripeCustomerId, stripeSubscriptionId FROM stripe_customers WHERE userId = ?1"
  ).bind(claim.userId).first();
  // The first invoice can arrive before Checkout establishes a subscription.
  if (!binding?.stripeSubscriptionId && claim.eventType === "invoice.paid") return null;
  const ignored = {received:true, verified:true, ignored:true, entitlementChanged:false};
  if (binding?.stripeCustomerId !== customer || binding.stripeSubscriptionId !== sub) return ignored;
  const current = await fetchStripeSubscriptionSnapshot(env, sub, customer);
  if (!current) throw new Error("Subscription lookup failed");
  if (current.metadata?.userId !== claim.userId || current.status !== "active" ||
      current.pending_update || current.items?.has_more || current.items?.data?.length !== 1) return ignored;
  const item = current.items.data[0];
  const price = item.price?.id;
  const premium = env.STRIPE_PREMIUM_PRICE_ID?.trim();
  const pro = env.STRIPE_PRO_PRICE_ID?.trim();
  if (!premium || !pro || premium === pro || ![premium, pro].includes(price) ||
      item.quantity !== 1) throw new Error("Unmapped subscription price");
  const plan = price === pro ? "pro" : "premium";
  const result = await env.DB.prepare(`
    UPDATE user_plans SET plan = ?1, updatedAt = ?2
      WHERE userId = ?3 AND (updatedAt IS NULL OR updatedAt <= ?2)
      AND EXISTS (SELECT 1 FROM stripe_customers WHERE userId = ?3
        AND stripeCustomerId = ?4 AND stripeSubscriptionId = ?5)
  `).bind(plan,claim.eventCreatedAt,claim.userId,customer,sub).run();
  if (!result.meta?.changes) return ignored;
  await syncStripeBillingIdentity(env, event, claim);
  await env.DB.prepare("UPDATE stripe_webhook_events SET plan = ?1 WHERE eventId = ?2")
    .bind(plan,claim.eventId).run();
  return {...ignored, ignored:false, entitlementChanged:true, resultingPlan:plan};
}

async function downgradeTerminalSubscription(env, event, claim) {
  if (
    claim?.eventType !== "customer.subscription.updated" ||
    !claim?.userId
  ) {
    return null;
  }

  const status = String(event?.data?.object?.status || "").toLowerCase();
  const terminal = ["canceled", "unpaid", "incomplete_expired"].includes(status);

  // cancel_at_period_end is intentionally not terminal. The subscriber keeps
  // access until Stripe actually ends the subscription.
  if (!terminal) return null;

  const result = await env.DB
    .prepare(`
      INSERT INTO user_plans (
        userId,
        plan,
        createdAt,
        updatedAt
      )
      VALUES (?1, 'basic', ?2, ?2)
      ON CONFLICT(userId)
      DO UPDATE SET
        plan = 'basic',
        updatedAt = excluded.updatedAt
      WHERE user_plans.updatedAt IS NULL
         OR user_plans.updatedAt <= excluded.updatedAt
    `)
    .bind(claim.userId, claim.eventCreatedAt)
    .run();

  const changed = Number(result?.meta?.changes || 0) > 0;

  return {
    received: true,
    verified: true,
    eventId: claim.eventId,
    eventType: claim.eventType,
    ignored: !changed,
    entitlementChanged: changed,
    resultingPlan: changed ? "basic" : null,
    userMapped: true,
    subscriptionStatus: status,
  };
}

async function handleStripeWebhook(request, env, ctx) {
  const webhookSecret =
    typeof env.STRIPE_WEBHOOK_SECRET === "string"
      ? env.STRIPE_WEBHOOK_SECRET.trim()
      : "";

  if (!isStripeWebhookSecret(webhookSecret)) {
    return hegevaWorker.fetch(request, env, ctx);
  }

  const signatureHeader = request.headers.get("Stripe-Signature");
  if (!signatureHeader) {
    return hegevaWorker.fetch(request, env, ctx);
  }

  let rawBytes;
  let event;

  try {
    rawBytes = await readRawBodyWithinLimit(request, STRIPE_WEBHOOK_BODY_LIMIT);
    if (rawBytes === null) return requestTooLargeResponse();
    const signatureValid = await verifyStripeWebhookSignature(
      rawBytes,
      signatureHeader,
      webhookSecret,
    );

    if (!signatureValid) {
      emitMonitor("stripe_webhook", "signature_invalid");
      return Response.json(
        { error: "Invalid Stripe webhook signature." },
        { status: 400 },
      );
    }

    event = JSON.parse(new TextDecoder().decode(rawBytes));
  } catch {
    return Response.json(
      { error: "Invalid Stripe webhook request." },
      { status: 400 },
    );
  }

  const paymentMode = String(env.PAYMENT_MODE || "").trim().toLowerCase();
  const eventMatchesMode =
    (paymentMode === "live" && event?.livemode === true) ||
    (paymentMode === "test" && event?.livemode === false);

  if (!eventMatchesMode) {
    emitMonitor("stripe_webhook", "mode_mismatch");
    return Response.json(
      { error: "Stripe event mode does not match the active payment mode." },
      { status: 400 },
    );
  }

  if (paymentMode === "test") {
    const source = extractMetadata(event.type, event.data?.object)?.hegevaTestScope;
    const local = String(env.HEGEVA_TEST_SCOPE || "").trim();
    const scopes = ["isolated", "legacy"];
    if (scopes.includes(source) && scopes.includes(local) && source !== local) {
      return Response.json({received:true, verified:true, ignored:true, foreignTestScope:true});
    }
  }

  if (deletedUserWebhookGuardEnabled(env)) {
    try {
      const disposition = await dispositionForDeletedTestUser({
        db: env.DB,
        event,
        paymentMode,
        publicAppUrl: String(env.PUBLIC_APP_URL || ""),
      });
      if (disposition.handled) {
        return Response.json({
          received: true,
          verified: true,
          ignored: disposition.ignored,
          duplicate: disposition.duplicate,
          entitlementChanged: false,
          deletedAccount: true,
        }, { headers: { "Cache-Control": "no-store" } });
      }
    } catch {
      emitMonitor("stripe_webhook", "deleted_user_reconciliation_blocked");
      return Response.json(
        { error: "Deleted account webhook reconciliation unavailable." },
        { status: 503, headers: { "Retry-After": "300" } },
      );
    }
  }

  let claim;
  try {
    claim = await claimStripeEvent(env, event);
  } catch (error) {
    console.error("HEGEVA_REQUEST_FAILURE", {
      reason: "stripe_event_claim_failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: "Stripe webhook event ledger unavailable." },
      { status: 500 },
    );
  }

  if (claim.invalid) {
    const delegatedRequest = new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body: rawBytes,
    });
    return hegevaWorker.fetch(delegatedRequest, env, ctx);
  }

  if (!claim.claimed) {
    const duplicateCanRefreshBillingIdentity = paymentMode !== "test" && (
      claim.eventType === "checkout.session.completed" ||
      claim.eventType === "invoice.paid");

    if (duplicateCanRefreshBillingIdentity) {
      try {
        await syncStripeBillingIdentity(env, event, claim);
      } catch (error) {
        console.error("HEGEVA_REQUEST_FAILURE", {
          reason: "stripe_duplicate_billing_identity_refresh_failed",
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      }
    }

    return Response.json({
      received: true,
      verified: true,
      duplicate: true,
      eventId: claim.eventId,
      eventType: claim.eventType,
      entitlementChanged: false,
      ignored: true,
      billingIdentityRefreshed: duplicateCanRefreshBillingIdentity,
    });
  }

  try {
    if (await hasNewerAppliedStripeEvent(env, claim)) {
      const responseData = {
        received: true,
        verified: true,
        stale: true,
        eventId: claim.eventId,
        eventType: claim.eventType,
        entitlementChanged: false,
        ignored: true,
      };
      await finalizeStripeEvent(env, claim.eventId, responseData);
      return Response.json(responseData);
    }

    if (paymentMode === "test" && claim.userId &&
        claim.eventType.startsWith("customer.subscription.")) {
      const obj = event.data.object;
      const binding = await env.DB.prepare(
        "SELECT stripeCustomerId, stripeSubscriptionId FROM stripe_customers WHERE userId = ?1"
      ).bind(claim.userId).first();
      if (binding?.stripeSubscriptionId &&
          (binding.stripeSubscriptionId !== obj.id || binding.stripeCustomerId !== stripeObjectId(obj.customer, "cus_"))) {
        const ignored = {received:true, verified:true, ignored:true, entitlementChanged:false};
        await finalizeStripeEvent(env, claim.eventId, ignored);
        return Response.json(ignored);
      }
    }

    const priceResult = await reconcileTestPrice(env, event, claim);
    if (priceResult) {
      await finalizeStripeEvent(env, claim.eventId, priceResult);
      return Response.json(priceResult);
    }

    await syncStripeBillingIdentity(env, event, claim);

    const terminalSubscriptionResult =
      await downgradeTerminalSubscription(env, event, claim);

    if (terminalSubscriptionResult) {
      await finalizeStripeEvent(env, claim.eventId, terminalSubscriptionResult);
      await reverseApprovedReferralRewards(env.DB, claim.userId, "entitlement-invalid");
      return Response.json(terminalSubscriptionResult);
    }
  } catch (error) {
    console.error("HEGEVA_REQUEST_FAILURE", {
      reason: "stripe_event_guard_failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    try {
      await releaseStripeEvent(env, claim.eventId);
    } catch {}
    return Response.json(
      { error: "Stripe webhook guard failed." },
      { status: 500 },
    );
  }

  const delegatedRequest = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: rawBytes,
  });

  const response = await hegevaWorker.fetch(delegatedRequest, env, ctx);
  const responseCopy = response.clone();

  if (!response.ok) {
    try {
      await releaseStripeEvent(env, claim.eventId);
    } catch (error) {
      console.error("HEGEVA_REQUEST_FAILURE", {
        reason: "stripe_event_release_failed",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return response;
  }

  try {
    const responseData = await responseCopy.json().catch(() => null);
    await finalizeStripeEvent(env, claim.eventId, responseData);
    if (claim.userId && responseData?.entitlementChanged === true) {
      if (["premium", "pro"].includes(responseData?.resultingPlan)) await reconcileReferralRewardForUser(env.DB, claim.userId);
      if (responseData?.resultingPlan === "basic") await reverseApprovedReferralRewards(env.DB, claim.userId, "entitlement-invalid");
    }
  } catch (error) {
    console.error("HEGEVA_REQUEST_FAILURE", {
      reason: "stripe_event_finalize_failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  return response;
}

const hegevaLedgerWorker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (
      url.pathname === "/api/billing/webhook" &&
      request.method === "POST"
    ) {
      return handleStripeWebhook(request, env, ctx);
    }

    if (
      url.pathname === "/api/billing/confirm" &&
      request.method === "POST"
    ) {
      return Response.json(
        {
          error: "Checkout confirmation no longer grants paid entitlement. Stripe webhooks are the source of truth.",
          code: "webhook_entitlement_required",
        },
        { status: 410 },
      );
    }

    return hegevaWorker.fetch(request, env, ctx);
  },
};

export default Sentry.withSentry(
  (env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT || "production",
    release: env.SENTRY_RELEASE || env.CF_VERSION_METADATA?.id,
    tracesSampleRate: 0,
    sendDefaultPii: false,
    beforeSend(event) {
      delete event.user;
      delete event.request;
      delete event.extra;
      return event;
    },
  }),
  hegevaLedgerWorker,
);
