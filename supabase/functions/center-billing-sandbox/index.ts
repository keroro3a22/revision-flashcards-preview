import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.sandbox.airwallex.com";
const SITE = "https://www.playandlearnclub.org";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\-\s]{8,20}$/;
const PRICE_ID = /^pri_[A-Za-z0-9]+$/;
const PRODUCT_ID = /^prd_[A-Za-z0-9]+$/;
const CHECKOUT_ID = /^bco_[A-Za-z0-9]+$/;
const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]+$/;
const PAYMENT_SOURCE_ID = /^psrc_[A-Za-z0-9]+$/;
const PAYMENT_METHOD_ID = /^(mtd|att)_[A-Za-z0-9]+$/;
const CARD_LAST4 = /^[0-9]{4}$/;
const SIGNUP_ID = /^[0-9a-f-]{36}$/i;
const PLANS: Record<number, { perSeat: number; monthly: number }> = {
  10: { perSeat: 28, monthly: 280 },
  20: { perSeat: 24, monthly: 480 },
  50: { perSeat: 19, monthly: 950 },
  100: { perSeat: 15, monthly: 1500 },
  200: { perSeat: 11, monthly: 2200 },
};
const SEAT_COUNTS = [10, 20, 50, 100, 200];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

let token = "";
let tokenExp = 0;
let ensuring: Promise<void> | null = null;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

function text(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function seatsOf(value: unknown) {
  const n = Math.round(Number(value));
  return PLANS[n] ? n : 0;
}

function money(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function sandboxReady() {
  return !!(Deno.env.get("AIRWALLEX_SANDBOX_CLIENT_ID") && Deno.env.get("AIRWALLEX_SANDBOX_API_KEY"));
}

function serviceHeaders() {
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  return {
    apikey: service,
    Authorization: "Bearer " + service,
    "content-type": "application/json",
  };
}

function airwallexFail(step: string, status: number, body: Record<string, unknown>) {
  const code = String(body.code || body.error || "");
  const message = String(body.message || "");
  console.error("sandbox airwallex " + step + " failed", status, code, message);
}

async function airwallexToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const id = Deno.env.get("AIRWALLEX_SANDBOX_CLIENT_ID") || "";
  const apiKey = Deno.env.get("AIRWALLEX_SANDBOX_API_KEY") || "";
  if (!id || !apiKey) {
    const error = new Error("測試付款還沒有接上。");
    (error as Error & { status?: number }).status = 503;
    throw error;
  }
  const response = await fetch(API + "/api/v1/authentication/login", {
    method: "POST",
    headers: {
      "x-client-id": id,
      "x-api-key": apiKey,
      "content-type": "application/json",
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.token) {
    airwallexFail("login", response.status, body as Record<string, unknown>);
    const error = new Error("測試付款未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  token = body.token;
  tokenExp = Date.parse(body.expires_at) || (Date.now() + 20 * 60 * 1000);
  return token;
}

async function airwallexGet(path: string) {
  const access = await airwallexToken();
  const response = await fetch(API + path, {
    headers: { Authorization: "Bearer " + access },
  });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body: body as Record<string, unknown> };
}

async function airwallexPost(path: string, payload: Record<string, unknown>) {
  const access = await airwallexToken();
  const response = await fetch(API + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body: body as Record<string, unknown> };
}

async function priceFor(seats: number) {
  const plan = PLANS[seats];
  const fallback = {
    seats,
    perSeatHkd: plan ? plan.perSeat : null as number | null,
    monthlyHkd: plan ? plan.monthly : null as number | null,
    set: !!plan,
    priceId: "",
  };
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !plan) return fallback;
  const response = await fetch(
    url + "/rest/v1/center_sandbox_seat_prices?seat_count=eq." + seats +
      "&select=seat_count,monthly_hkd,airwallex_price_id",
    { headers: { ...serviceHeaders(), Accept: "application/json" } },
  ).catch(() => null);
  if (!response || !response.ok) return fallback;
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
  const storedMonthly = money(row && row.monthly_hkd);
  const monthlyHkd = plan.monthly;
  const priceId = storedMonthly === plan.monthly &&
      PRICE_ID.test(String(row && row.airwallex_price_id || ""))
    ? String(row.airwallex_price_id)
    : "";
  return {
    seats,
    perSeatHkd: plan.perSeat,
    monthlyHkd,
    set: monthlyHkd !== null,
    priceId,
  };
}

async function savePriceId(seats: number, priceId: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !PLANS[seats] || !PRICE_ID.test(priceId)) return;
  await fetch(url + "/rest/v1/center_sandbox_seat_prices?seat_count=eq." + seats, {
    method: "PATCH",
    headers: serviceHeaders(),
    body: JSON.stringify({
      airwallex_price_id: priceId,
      monthly_hkd: PLANS[seats].monthly,
      updated_at: new Date().toISOString(),
    }),
  }).catch(() => null);
}

function itemsOf(body: Record<string, unknown>) {
  return Array.isArray(body.items) ? body.items as Record<string, unknown>[] : [];
}

function metaOf(row: Record<string, unknown>) {
  return row.metadata && typeof row.metadata === "object"
    ? row.metadata as Record<string, unknown>
    : {};
}

async function findOrCreateProduct() {
  const listed = await airwallexGet("/api/v1/billing/products?active=true&page_size=100");
  if (!listed.ok) {
    airwallexFail("list products", listed.status, listed.body);
    return "";
  }
  for (const item of itemsOf(listed.body)) {
    const meta = metaOf(item);
    if (meta.kind === "center-sandbox" && meta.plan === "p6" && PRODUCT_ID.test(String(item.id || ""))) {
      return String(item.id);
    }
  }
  const created = await airwallexPost("/api/v1/billing/products/create", {
    request_id: crypto.randomUUID(),
    name: "Play and Learn Club P6 center seats sandbox",
    description: "Sandbox monthly P6 student seats for a tutoring center preview.",
    unit: "month",
    metadata: { kind: "center-sandbox", plan: "p6" },
  });
  if (!created.ok || !PRODUCT_ID.test(String(created.body.id || ""))) {
    airwallexFail("create product", created.status, created.body);
    return "";
  }
  return String(created.body.id);
}

function matchingPrice(item: Record<string, unknown>, seats: number) {
  const plan = PLANS[seats];
  const meta = metaOf(item);
  const recurring = item.recurring && typeof item.recurring === "object"
    ? item.recurring as Record<string, unknown>
    : {};
  return PRICE_ID.test(String(item.id || "")) &&
    String(item.currency || "") === "HKD" &&
    String(item.pricing_model || "") === "FLAT" &&
    money(item.flat_amount) === plan.monthly &&
    Number(recurring.period) === 1 &&
    String(recurring.period_unit || "") === "MONTH" &&
    meta.kind === "center-sandbox" &&
    meta.seats === String(seats);
}

async function findOrCreatePrice(productId: string, seats: number) {
  const plan = PLANS[seats];
  const listed = await airwallexGet(
    "/api/v1/billing/prices?product_id=" + encodeURIComponent(productId) +
      "&currency=HKD&active=true&page_size=100",
  );
  if (!listed.ok) {
    airwallexFail("list prices", listed.status, listed.body);
    return "";
  }
  for (const item of itemsOf(listed.body)) {
    if (matchingPrice(item, seats)) return String(item.id);
  }
  const created = await airwallexPost("/api/v1/billing/prices/create", {
    request_id: crypto.randomUUID(),
    product_id: productId,
    currency: "HKD",
    pricing_model: "FLAT",
    flat_amount: plan.monthly,
    billing_type: "IN_ADVANCE",
    recurring: { period: 1, period_unit: "MONTH" },
    description: "Sandbox P6 " + seats + " seats, HK$" + plan.perSeat + " per seat, HK$" + plan.monthly + " per month",
    metadata: { kind: "center-sandbox", plan: "p6", seats: String(seats) },
  });
  if (!created.ok || !PRICE_ID.test(String(created.body.id || ""))) {
    airwallexFail("create price " + seats, created.status, created.body);
    return "";
  }
  return String(created.body.id);
}

async function ensureBillingPrices() {
  if (!sandboxReady()) return;
  if (ensuring) return ensuring;
  ensuring = (async () => {
    const missing: number[] = [];
    for (const seats of SEAT_COUNTS) {
      const price = await priceFor(seats);
      if (!price.priceId) missing.push(seats);
    }
    if (!missing.length) return;
    const productId = await findOrCreateProduct();
    if (!productId) return;
    for (const seats of missing) {
      const priceId = await findOrCreatePrice(productId, seats);
      if (priceId) await savePriceId(seats, priceId);
    }
  })().finally(() => {
    ensuring = null;
  });
  return ensuring;
}

async function saveSignup(row: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return "";
  const response = await fetch(url + "/rest/v1/center_sandbox_signups", {
    method: "POST",
    headers: { ...serviceHeaders(), Prefer: "return=representation" },
    body: JSON.stringify(row),
  });
  if (!response.ok) return "";
  const saved = await response.json().catch(() => []);
  const id = Array.isArray(saved) && saved[0] ? String(saved[0].id || "") : "";
  return SIGNUP_ID.test(id) ? id : "";
}

async function updateSignup(id: string, patch: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !SIGNUP_ID.test(id)) return;
  await fetch(url + "/rest/v1/center_sandbox_signups?id=eq." + id, {
    method: "PATCH",
    headers: serviceHeaders(),
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  }).catch(() => null);
}

async function readSignup(id: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !SIGNUP_ID.test(id)) return null;
  const response = await fetch(
    url + "/rest/v1/center_sandbox_signups?id=eq." + id +
      "&select=id,center_name,seat_count,monthly_hkd,checkout_id,subscription_id,status",
    { headers: { ...serviceHeaders(), Accept: "application/json" } },
  ).catch(() => null);
  if (!response || !response.ok) return null;
  const rows = await response.json().catch(() => []);
  return Array.isArray(rows) && rows[0] ? rows[0] as Record<string, unknown> : null;
}

async function createCheckout(input: {
  signupId: string;
  centerName: string;
  email: string;
  seats: number;
  priceId: string;
}) {
  const payload: Record<string, unknown> = {
    request_id: crypto.randomUUID(),
    mode: "SUBSCRIPTION",
    ui_mode: "HOSTED",
    locale: "ZH",
    currency: "HKD",
    customer_data: {
      email: input.email,
      name: input.centerName,
      type: "BUSINESS",
    },
    customer_data_collection: {
      billing_address: "REQUIRED",
      email: "REQUIRED",
      name: "REQUIRED",
    },
    line_items: [{ price_id: input.priceId, quantity: 1 }],
    payment_options: {
      payment_method_types: ["card"],
    },
    subscription_data: {
      days_until_due: 0,
      metadata: {
        kind: "center-sandbox",
        signup: input.signupId,
        seats: String(input.seats),
      },
    },
    metadata: {
      kind: "center-sandbox",
      signup: input.signupId,
      seats: String(input.seats),
    },
    success_url: SITE + "/centers/sandbox/return/?signup=" + encodeURIComponent(input.signupId),
    back_url: SITE + "/centers/sandbox/",
  };
  const legal = Deno.env.get("AIRWALLEX_SANDBOX_LEGAL_ENTITY_ID") || "";
  const account = Deno.env.get("AIRWALLEX_SANDBOX_LINKED_PAYMENT_ACCOUNT_ID") || "";
  if (legal) payload.legal_entity_id = legal;
  if (account) payload.linked_payment_account_id = account;

  const created = await airwallexPost("/api/v1/billing/billing_checkouts/create", payload);
  if (!created.ok || !created.body.id || !created.body.url) {
    airwallexFail("billing checkout", created.status, created.body);
    const error = new Error("測試每月訂閱未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  return { id: String(created.body.id), url: String(created.body.url) };
}

async function checkoutStatus(id: string) {
  const found = await airwallexGet("/api/v1/billing/billing_checkouts/" + id);
  if (!found.ok || !found.body.id) return null;
  return found.body as {
    id?: string;
    status?: string;
    subscription_id?: string;
  };
}

function priceBody(price: {
  seats: number;
  perSeatHkd: number | null;
  monthlyHkd: number | null;
  set: boolean;
  priceId: string;
}) {
  return {
    seats: price.seats,
    plan: "p6",
    perSeatHkd: price.perSeatHkd,
    monthlyHkd: price.monthlyHkd,
    set: price.set,
    ready: sandboxReady() && price.set && !!price.priceId,
    sandbox: true,
    connected: sandboxReady(),
  };
}

function planLabel(seats: number) {
  return "P6 · " + seats + " seats";
}

function hkdText(value: unknown) {
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n)) return "";
  return "HK$" + n.toLocaleString("en-HK");
}

function periodEndText(value: unknown) {
  const raw = String(value || "");
  const at = Date.parse(raw);
  if (!Number.isFinite(at)) return "";
  return new Date(at).toLocaleDateString("en-HK", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Hong_Kong",
  });
}

function cardBrandLabel(value: unknown) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "visa") return "Visa";
  if (raw === "mastercard") return "Mastercard";
  if (raw === "american express" || raw === "amex") return "American Express";
  if (raw === "union pay" || raw === "unionpay" || raw === "chinaunionpay") return "UnionPay";
  if (raw === "jcb") return "JCB";
  if (raw === "discover") return "Discover";
  if (raw === "diners club international" || raw === "diners") return "Diners Club";
  if (raw === "maestro") return "Maestro";
  return "";
}

function cardFromMethod(body: Record<string, unknown>) {
  const type = String(body.type || "");
  const nested = type === "applepay"
    ? body.applepay
    : type === "googlepay"
    ? body.googlepay
    : body.card;
  const card = nested && typeof nested === "object" ? nested as Record<string, unknown> : null;
  const tokenCard = card && card.tokenized_card && typeof card.tokenized_card === "object"
    ? card.tokenized_card as Record<string, unknown>
    : null;
  const brand = cardBrandLabel(card && card.brand) || cardBrandLabel(tokenCard && tokenCard.brand);
  const last4 = String((card && card.last4) || (tokenCard && tokenCard.last4) || "");
  if (!brand || !CARD_LAST4.test(last4)) return null;
  return { brand, last4 };
}

async function subscriptionCard(paymentSourceId: string) {
  if (!PAYMENT_SOURCE_ID.test(paymentSourceId)) return null;
  const source = await airwallexGet(
    "/api/v1/billing/payment_sources/" + encodeURIComponent(paymentSourceId),
  );
  const methodId = String(source.body.external_id || "");
  if (!source.ok || !PAYMENT_METHOD_ID.test(methodId)) {
    airwallexFail("retrieve payment source", source.status, source.body);
    return null;
  }
  const method = await airwallexGet("/api/v1/pa/payment_methods/" + encodeURIComponent(methodId));
  if (!method.ok) {
    airwallexFail("retrieve payment method", method.status, method.body);
    return null;
  }
  return cardFromMethod(method.body);
}

async function subscriptionItems(subscriptionId: string) {
  const listed = await airwallexGet(
    "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/items?page_size=20",
  );
  if (!listed.ok) {
    airwallexFail("list subscription items", listed.status, listed.body);
    return [];
  }
  return itemsOf(listed.body);
}

function changeItems(items: Record<string, unknown>[], priceId: string) {
  const next: Record<string, unknown>[] = [];
  for (const item of items) {
    const id = String(item.id || "");
    if (id) next.push({ id, deleted: true, proration_mode: "PRORATED" });
  }
  next.push({ price_id: priceId, quantity: 1, proration_mode: "PRORATED" });
  return next;
}

function chargeText(preview: Record<string, unknown>, nextSeats: number, nextMonthly: number) {
  const total = Math.round(Number(preview.total_amount) * 100) / 100;
  const next = planLabel(nextSeats) + ", " + hkdText(nextMonthly) + " / month";
  if (!Number.isFinite(total) || total === 0) {
    return "No extra test charge now. From the next monthly bill the plan is " + next + ".";
  }
  if (total > 0) {
    return "The sandbox would charge " + hkdText(total) +
      " now for the rest of this month. No real card is charged. From the next monthly bill the plan is " + next + ".";
  }
  return "The sandbox would credit " + hkdText(Math.abs(total)) +
    " for unused time this month. From the next monthly bill the plan is " + next + ".";
}

async function manageBody(row: Record<string, unknown>) {
  const seats = seatsOf(row.seat_count) || Number(row.seat_count) || 0;
  const plan = PLANS[seats] || null;
  const monthlyHkd = plan ? plan.monthly : money(row.monthly_hkd);
  const subscriptionId = String(row.subscription_id || "");
  const base = {
    sandbox: true,
    signup: String(row.id || ""),
    centerName: String(row.center_name || ""),
    plan: "P6",
    level: "P6",
    seats,
    monthlyHkd,
    planLabel: planLabel(seats),
    hasSubscription: false,
    canChange: false,
    canCancel: false,
    cancelAtPeriodEnd: false,
    periodEndsAt: "",
    statusLabel: "",
    nextRenewalText: "No renewal date",
    showCard: false,
    cardText: "",
    statusText: "",
    note: "This is a sandbox preview. No public center website is opened, and no real card is charged.",
  };
  if (!SUBSCRIPTION_ID.test(subscriptionId)) {
    return {
      ...base,
      statusLabel: "No Airwallex subscription",
      statusText: "This sandbox sign-up does not have an Airwallex subscription on file.",
      note: "Finish the sandbox checkout with a test card first. No public center website is opened.",
    };
  }
  const found = await airwallexGet("/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId));
  if (!found.ok || !found.body.id) {
    airwallexFail("retrieve subscription", found.status, found.body);
    return {
      ...base,
      hasSubscription: true,
      statusLabel: "Could not load",
      statusText: "The sandbox Airwallex subscription could not be loaded.",
      note: "Please try again. Seats were not changed.",
    };
  }
  const status = String(found.body.status || "");
  const cancelAtPeriodEnd = found.body.cancel_at_period_end === true;
  const periodEndsAt = String(found.body.current_period_ends_at || found.body.next_billing_at || "");
  const nextBillingAt = String(found.body.next_billing_at || found.body.current_period_ends_at || "");
  const until = periodEndText(periodEndsAt);
  const renewal = periodEndText(nextBillingAt);
  const active = status === "ACTIVE" || status === "IN_TRIAL";
  let statusLabel = "Active";
  let statusText = "The sandbox monthly subscription is active. No real card was charged.";
  let nextRenewalText = renewal || "No renewal date";
  if (cancelAtPeriodEnd) {
    statusLabel = until ? "Stops on " + until : "Stops at the end of this month";
    statusText = until
      ? "This sandbox subscription will stop on " + until + ". Later months will not be charged."
      : "This sandbox subscription will stop at the end of the month already paid.";
    nextRenewalText = until
      ? "No further renewal. The sandbox preview stays through " + until + "."
      : "No further renewal. The sandbox preview stays through the month already paid.";
  } else if (status === "CANCELLED") {
    statusLabel = "Cancelled";
    statusText = "This sandbox subscription is cancelled.";
    nextRenewalText = "No renewal date";
  } else if (status === "UNPAID") {
    statusLabel = "Payment failed";
    statusText = "The latest sandbox monthly payment did not go through.";
  } else if (status === "PENDING") {
    statusLabel = "Not started yet";
    statusText = "This sandbox subscription has not started yet.";
  } else if (!active) {
    statusLabel = status || "Unknown";
  }
  const card = await subscriptionCard(String(found.body.payment_source_id || ""));
  return {
    ...base,
    hasSubscription: true,
    canChange: active && !cancelAtPeriodEnd,
    canCancel: active && !cancelAtPeriodEnd,
    cancelAtPeriodEnd,
    periodEndsAt,
    statusLabel,
    nextRenewalText,
    showCard: true,
    cardText: card ? card.brand + " ending " + card.last4 : "Card details could not be loaded.",
    statusText,
    note: "This is a sandbox preview. Students are not created, and no public center website is opened.",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "這個動作不可用。" });

  try {
    const raw = await req.text();
    if (raw.length > 4000) return json(400, { error: "這次資料未能讀取。" });
    const input = JSON.parse(raw || "{}") as Record<string, unknown>;
    const action = text(input.action, 24) || "price";

    if (action === "price" || action === "plans") {
      await ensureBillingPrices().catch((error) => {
        console.error("ensure sandbox billing prices failed", error instanceof Error ? error.message : "error");
      });
      if (action === "plans") {
        const plans = [];
        for (const seats of SEAT_COUNTS) plans.push(priceBody(await priceFor(seats)));
        return json(200, { plan: "p6", sandbox: true, connected: sandboxReady(), plans });
      }
      const seats = seatsOf(input.seats);
      if (!seats) return json(400, { error: "請選擇 10、20、50、100 或 200 個座位。" });
      return json(200, priceBody(await priceFor(seats)));
    }

    if (action === "status") {
      const signupId = text(input.signup, 36);
      const row = await readSignup(signupId);
      if (!row) return json(404, { error: "找不到這次測試登記。" });
      const checkoutId = String(row.checkout_id || "");
      let paid = row.status === "paid";
      let subscriptionId = String(row.subscription_id || "");
      if (!paid && CHECKOUT_ID.test(checkoutId) && sandboxReady()) {
        const checkout = await checkoutStatus(checkoutId).catch(() => null);
        if (checkout && checkout.status === "COMPLETED") {
          paid = true;
          subscriptionId = String(checkout.subscription_id || subscriptionId);
          await updateSignup(signupId, {
            status: "paid",
            subscription_id: subscriptionId || null,
          });
          row.status = "paid";
          row.subscription_id = subscriptionId;
        }
      }
      return json(200, {
        sandbox: true,
        centerName: String(row.center_name || ""),
        seats: Number(row.seat_count) || 0,
        monthlyHkd: money(row.monthly_hkd),
        paid,
        subscriptionId: paid ? subscriptionId : "",
        connected: sandboxReady(),
      });
    }

    if (action === "manage" || action === "preview" || action === "changeseats" || action === "cancel" || action === "keep") {
      const signupId = text(input.signup, 36);
      const row = await readSignup(signupId);
      if (!row) return json(404, { error: "找不到這次測試登記。" });
      if (row.status !== "paid") {
        return json(409, { error: "Finish the sandbox checkout with a test card first." });
      }
      if (!sandboxReady()) {
        return json(503, { error: "測試付款還沒有接上。" });
      }
      const snapshot = await manageBody(row);

      if (action === "manage") return json(200, snapshot);

      if (!snapshot.hasSubscription) {
        return json(409, {
          error: action === "cancel" || action === "keep"
            ? "This sandbox sign-up does not have an Airwallex subscription to cancel."
            : "This sandbox sign-up does not have an Airwallex subscription, so the seat count cannot be changed.",
        });
      }
      if (snapshot.statusText === "The sandbox Airwallex subscription could not be loaded.") {
        return json(502, { error: "The sandbox Airwallex subscription could not be loaded. Please try again." });
      }

      const subscriptionId = String(row.subscription_id || "");

      if (action === "cancel") {
        if (!snapshot.canCancel) {
          return json(409, { error: snapshot.cancelAtPeriodEnd
            ? "This sandbox subscription is already set to stop at the end of the paid month."
            : "This sandbox subscription cannot be cancelled from this page." });
        }
        const updated = await airwallexPost(
          "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/update",
          { request_id: crypto.randomUUID(), cancel_at_period_end: true },
        );
        if (!updated.ok || updated.body.cancel_at_period_end !== true) {
          airwallexFail("cancel at period end", updated.status, updated.body);
          return json(502, { error: "The sandbox subscription could not be cancelled. Please try again." });
        }
        const next = await manageBody(row);
        const until = periodEndText(next.periodEndsAt);
        return json(200, {
          ...next,
          doneText: until
            ? "The sandbox subscription will stop on " + until + ". Later months will not be charged."
            : "The sandbox subscription will stop at the end of the month already paid.",
        });
      }

      if (action === "keep") {
        if (!snapshot.cancelAtPeriodEnd) {
          return json(409, { error: "This sandbox subscription is not set to cancel." });
        }
        const updated = await airwallexPost(
          "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/update",
          { request_id: crypto.randomUUID(), cancel_at_period_end: false },
        );
        if (!updated.ok || updated.body.cancel_at_period_end === true) {
          airwallexFail("keep subscription", updated.status, updated.body);
          return json(502, { error: "The sandbox subscription could not be kept. Please try again." });
        }
        const next = await manageBody(row);
        return json(200, { ...next, doneText: "The sandbox subscription will continue." });
      }

      const nextSeats = seatsOf(input.seats);
      if (!nextSeats) return json(400, { error: "Choose 10, 20, 50, 100, or 200 seats." });
      if (nextSeats === snapshot.seats) return json(400, { error: "That is already the current seat count." });
      if (!snapshot.canChange) return json(409, { error: "The seat count cannot be changed on this sandbox subscription." });

      await ensureBillingPrices().catch((error) => {
        console.error("ensure sandbox billing prices failed", error instanceof Error ? error.message : "error");
      });
      const price = await priceFor(nextSeats);
      if (!price.priceId) {
        return json(503, { error: "That sandbox seat plan is not connected yet." });
      }
      const items = await subscriptionItems(subscriptionId);
      if (!items.length) {
        return json(502, { error: "The current sandbox Airwallex plan could not be read. Seats were not changed." });
      }
      const change = {
        billing_action: "IMMEDIATE_CHARGE_AND_KEEP_CYCLE",
        default_proration_mode: "PRORATED",
        items: changeItems(items, price.priceId),
      };
      const previewed = await airwallexPost("/api/v1/billing/invoices/preview", {
        subscription_id: subscriptionId,
        ...change,
      });
      if (!previewed.ok) {
        airwallexFail("preview seat change", previewed.status, previewed.body);
        return json(502, { error: "The sandbox charge for that seat count could not be checked. Seats were not changed." });
      }
      const previewText = chargeText(previewed.body, nextSeats, price.monthlyHkd || PLANS[nextSeats].monthly);
      if (action === "preview") {
        return json(200, {
          seats: nextSeats,
          monthlyHkd: price.monthlyHkd,
          chargeNow: Math.round(Number(previewed.body.total_amount) * 100) / 100,
          chargeText: previewText,
        });
      }

      const updated = await airwallexPost(
        "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/update",
        {
          request_id: crypto.randomUUID(),
          ...change,
          immediate_charge_options: {
            collection_method: "AUTO_CHARGE",
            payment_behavior: "ERROR_IF_UNPAID",
          },
        },
      );
      if (!updated.ok) {
        airwallexFail("change seats", updated.status, updated.body);
        return json(502, { error: "The sandbox seat count could not be changed. The current plan is unchanged." });
      }
      await updateSignup(signupId, {
        seat_count: nextSeats,
        monthly_hkd: price.monthlyHkd,
      });
      row.seat_count = nextSeats;
      row.monthly_hkd = price.monthlyHkd;
      const next = await manageBody(row);
      return json(200, {
        ...next,
        doneText: "The sandbox plan now has " + nextSeats + " P6 seats. " + previewText,
      });
    }

    if (action !== "checkout") return json(400, { error: "這個動作不可用。" });

    const centerName = text(input.centerName, 80);
    const contactName = text(input.contactName, 80);
    const email = text(input.email, 254).toLowerCase();
    const phone = text(input.phone, 20);
    const address = text(input.address, 200);
    const seats = seatsOf(input.seats);

    if (!centerName) return json(400, { error: "請填寫補習社名稱。" });
    if (!contactName) return json(400, { error: "請填寫聯絡人姓名。" });
    if (!EMAIL.test(email)) return json(400, { error: "請填寫有效電郵。" });
    if (!PHONE.test(phone)) return json(400, { error: "請填寫電話。" });
    if (!address) return json(400, { error: "請填寫地址。" });
    if (!seats) return json(400, { error: "請選擇 10、20、50、100 或 200 個座位。" });
    if (!sandboxReady()) {
      return json(503, { error: "測試付款還沒有接上。請先在 Supabase 加入 sandbox 密鑰。" });
    }

    await ensureBillingPrices().catch((error) => {
      console.error("ensure sandbox billing prices failed", error instanceof Error ? error.message : "error");
    });
    const price = await priceFor(seats);
    if (!price.set || price.monthlyHkd === null) {
      return json(409, { error: "這個座位計畫的每月價錢尚未設定。", set: false, seats });
    }
    if (!price.priceId) {
      return json(503, { error: "這個測試座位計畫尚未接上。", set: true, seats, monthlyHkd: price.monthlyHkd });
    }

    const signupId = await saveSignup({
      center_name: centerName,
      contact_name: contactName,
      email,
      phone,
      address,
      seat_count: seats,
      monthly_hkd: price.monthlyHkd,
      status: "started",
    });
    if (!signupId) return json(500, { error: "測試登記未能保存。請稍後再試。" });

    const checkout = await createCheckout({
      signupId,
      centerName,
      email,
      seats,
      priceId: price.priceId,
    });
    await updateSignup(signupId, { checkout_id: checkout.id, status: "checkout" });
    return json(200, { url: checkout.url, signup: signupId, sandbox: true });
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "測試付款未能打開。請稍後再試。";
    return json(status, { error: message });
  }
});
