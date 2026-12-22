import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.airwallex.com";
const SITE = "https://www.playandlearnclub.org";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const PHONE = /^[0-9+()\-\s]{8,20}$/;
const PRICE_ID = /^pri_[A-Za-z0-9]+$/;
const PRODUCT_ID = /^prd_[A-Za-z0-9]+$/;
const CHECKOUT_ID = /^bco_[A-Za-z0-9]+$/;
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
  console.error("airwallex " + step + " failed", status, code, message);
}

async function airwallexToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const id = Deno.env.get("AIRWALLEX_CLIENT_ID") || "";
  const apiKey = Deno.env.get("AIRWALLEX_API_KEY") || "";
  if (!id || !apiKey) {
    const error = new Error("付款還沒有接上。");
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
    const error = new Error("付款未能打開。請稍後再試。");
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
    url + "/rest/v1/center_seat_prices?seat_count=eq." + seats + "&select=seat_count,monthly_hkd,airwallex_price_id",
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
  await fetch(url + "/rest/v1/center_seat_prices?seat_count=eq." + seats, {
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
    if (meta.kind === "center" && meta.plan === "p6" && PRODUCT_ID.test(String(item.id || ""))) {
      return String(item.id);
    }
  }
  const created = await airwallexPost("/api/v1/billing/products/create", {
    request_id: crypto.randomUUID(),
    name: "Play and Learn Club P6 center seats",
    description: "Monthly P6 student seats for a tutoring center.",
    unit: "month",
    metadata: { kind: "center", plan: "p6" },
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
    (meta.seats === String(seats) || meta.kind === "center");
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
    if (matchingPrice(item, seats) && metaOf(item).seats === String(seats)) {
      return String(item.id);
    }
  }
  const created = await airwallexPost("/api/v1/billing/prices/create", {
    request_id: crypto.randomUUID(),
    product_id: productId,
    currency: "HKD",
    pricing_model: "FLAT",
    flat_amount: plan.monthly,
    billing_type: "IN_ADVANCE",
    recurring: { period: 1, period_unit: "MONTH" },
    description: "P6 " + seats + " seats, HK$" + plan.perSeat + " per seat, HK$" + plan.monthly + " per month",
    metadata: { kind: "center", plan: "p6", seats: String(seats) },
  });
  if (!created.ok || !PRICE_ID.test(String(created.body.id || ""))) {
    airwallexFail("create price " + seats, created.status, created.body);
    return "";
  }
  return String(created.body.id);
}

async function ensureBillingPrices() {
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
  const response = await fetch(url + "/rest/v1/center_signups", {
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
  await fetch(url + "/rest/v1/center_signups?id=eq." + id, {
    method: "PATCH",
    headers: serviceHeaders(),
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  }).catch(() => null);
}

const RESERVED_USERNAME = /^(abc_tutoring|abc_student|abc_p6_(0[1-9]|[1-4][0-9]|50))$/;

async function usernameTaken(username: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return true;
  const headers = { ...serviceHeaders(), Accept: "application/json" };
  const checks = [
    url + "/rest/v1/profiles?username=eq." + encodeURIComponent(username) + "&select=username",
    url + "/rest/v1/tutoring_seats?username=eq." + encodeURIComponent(username) + "&select=username",
    url + "/rest/v1/tutoring_centers?admin_username=eq." + encodeURIComponent(username) + "&select=admin_username",
    url + "/rest/v1/center_signups?admin_username=eq." + encodeURIComponent(username) + "&select=admin_username",
  ];
  for (const path of checks) {
    const response = await fetch(path, { headers }).catch(() => null);
    if (!response || !response.ok) return true;
    const rows = await response.json().catch(() => []);
    if (Array.isArray(rows) && rows.length) return true;
  }
  return false;
}

async function makeAdminUsername() {
  for (let i = 0; i < 8; i++) {
    const username = "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 11);
    if (!USERNAME.test(username) || RESERVED_USERNAME.test(username)) continue;
    if (!(await usernameTaken(username))) return username;
  }
  return "";
}

async function readSignup(id: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !SIGNUP_ID.test(id)) return null;
  const response = await fetch(
    url + "/rest/v1/center_signups?id=eq." + id + "&select=id,center_name,seat_count,monthly_hkd,checkout_id,subscription_id,status",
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
        kind: "center",
        signup: input.signupId,
        seats: String(input.seats),
      },
    },
    metadata: {
      kind: "center",
      signup: input.signupId,
      seats: String(input.seats),
    },
    success_url: SITE + "/centers/return/?signup=" + encodeURIComponent(input.signupId),
    back_url: SITE + "/centers/",
  };
  const legal = Deno.env.get("AIRWALLEX_LEGAL_ENTITY_ID") || "";
  const account = Deno.env.get("AIRWALLEX_LINKED_PAYMENT_ACCOUNT_ID") || "";
  if (legal) payload.legal_entity_id = legal;
  if (account) payload.linked_payment_account_id = account;

  const created = await airwallexPost("/api/v1/billing/billing_checkouts/create", payload);
  if (!created.ok || !created.body.id || !created.body.url) {
    airwallexFail("billing checkout", created.status, created.body);
    const error = new Error("每月訂閱未能打開。請稍後再試。");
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
    ready: price.set && !!price.priceId,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "這個動作不可用。" });

  try {
    const raw = await req.text();
    if (raw.length > 4000) return json(400, { error: "這次資料未能讀取。" });
    const input = JSON.parse(raw || "{}") as Record<string, unknown>;
    const action = text(input.action, 20) || "price";

    if (action === "price" || action === "plans") {
      await ensureBillingPrices().catch((error) => {
        console.error("ensure billing prices failed", error instanceof Error ? error.message : "error");
      });
      if (action === "plans") {
        const plans = [];
        for (const seats of SEAT_COUNTS) plans.push(priceBody(await priceFor(seats)));
        return json(200, { plan: "p6", plans });
      }
      const seats = seatsOf(input.seats);
      if (!seats) return json(400, { error: "請選擇 10、20、50、100 或 200 個座位。" });
      return json(200, priceBody(await priceFor(seats)));
    }

    if (action === "status") {
      const signupId = text(input.signup, 36);
      const row = await readSignup(signupId);
      if (!row) return json(404, { error: "找不到這次登記。" });
      const checkoutId = String(row.checkout_id || "");
      let paid = row.status === "paid";
      let subscriptionId = String(row.subscription_id || "");
      if (!paid && CHECKOUT_ID.test(checkoutId)) {
        const checkout = await checkoutStatus(checkoutId).catch(() => null);
        if (checkout && checkout.status === "COMPLETED") {
          paid = true;
          subscriptionId = String(checkout.subscription_id || subscriptionId);
          await updateSignup(signupId, {
            status: "paid",
            subscription_id: subscriptionId || null,
          });
        }
      }
      return json(200, {
        centerName: String(row.center_name || ""),
        seats: Number(row.seat_count) || 0,
        monthlyHkd: money(row.monthly_hkd),
        paid,
        subscriptionId: paid ? subscriptionId : "",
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

    await ensureBillingPrices().catch((error) => {
      console.error("ensure billing prices failed", error instanceof Error ? error.message : "error");
    });
    const price = await priceFor(seats);
    if (!price.set || price.monthlyHkd === null) {
      return json(409, { error: "這個座位計畫的每月價錢尚未設定。", set: false, seats });
    }
    if (!price.priceId) {
      return json(503, { error: "這個座位計畫的每月訂閱尚未接上。", set: true, seats, monthlyHkd: price.monthlyHkd });
    }

    const adminUsername = await makeAdminUsername();
    if (!adminUsername) return json(500, { error: "登記未能保存。請稍後再試。" });

    const signupId = await saveSignup({
      center_name: centerName,
      contact_name: contactName,
      email,
      phone,
      address,
      seat_count: seats,
      admin_username: adminUsername,
      monthly_hkd: price.monthlyHkd,
      status: "started",
    });
    if (!signupId) return json(500, { error: "登記未能保存。請稍後再試。" });

    const checkout = await createCheckout({
      signupId,
      centerName,
      email,
      seats,
      priceId: price.priceId,
    });
    await updateSignup(signupId, { checkout_id: checkout.id, status: "checkout" });
    return json(200, { url: checkout.url, signup: signupId });
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "付款未能打開。請稍後再試。";
    return json(status, { error: message });
  }
});
