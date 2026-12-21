import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.airwallex.com";
const SITE = "https://www.playandlearnclub.org";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const PHONE = /^[0-9+()\-\s]{8,20}$/;
const PRICE_ID = /^pri_[A-Za-z0-9]+$/;
const CHECKOUT_ID = /^bco_[A-Za-z0-9]+$/;
const SIGNUP_ID = /^[0-9a-f-]{36}$/i;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

let token = "";
let tokenExp = 0;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

function text(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function seatsOf(value: unknown) {
  const n = Math.round(Number(value));
  if (!Number.isInteger(n) || n < 1 || n > 200) return 0;
  return n;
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
    console.error("airwallex login failed", response.status);
    const error = new Error("付款未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  token = body.token;
  tokenExp = Date.parse(body.expires_at) || (Date.now() + 20 * 60 * 1000);
  return token;
}

async function priceFor(seats: number) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return { seats, set: false, monthlyHkd: null as number | null, priceId: "" };
  const response = await fetch(
    url + "/rest/v1/center_seat_prices?seat_count=eq." + seats + "&select=seat_count,monthly_hkd,airwallex_price_id",
    { headers: { ...serviceHeaders(), Accept: "application/json" } },
  ).catch(() => null);
  if (!response || !response.ok) {
    return { seats, set: false, monthlyHkd: null as number | null, priceId: "" };
  }
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
  const monthlyHkd = money(row && row.monthly_hkd);
  const priceId = PRICE_ID.test(String(row && row.airwallex_price_id || ""))
    ? String(row.airwallex_price_id)
    : "";
  return {
    seats,
    set: monthlyHkd !== null,
    monthlyHkd,
    priceId,
  };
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
  const access = await airwallexToken();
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
      payment_method_save: {
        mode: "ENABLED",
        next_triggered_by: "MERCHANT",
      },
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

  const response = await fetch(API + "/api/v1/billing/billing_checkouts/create", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id || !body.url) {
    console.error("billing checkout failed", response.status);
    const error = new Error("每月訂閱未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  return { id: String(body.id), url: String(body.url) };
}

async function checkoutStatus(id: string) {
  const access = await airwallexToken();
  const response = await fetch(API + "/api/v1/billing/billing_checkouts/" + id, {
    headers: { Authorization: "Bearer " + access },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) return null;
  return body as {
    id?: string;
    status?: string;
    subscription_id?: string;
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

    if (action === "price") {
      const seats = seatsOf(input.seats);
      if (!seats) return json(400, { error: "請選擇學生座位數目。" });
      const price = await priceFor(seats);
      return json(200, {
        seats: price.seats,
        set: price.set,
        monthlyHkd: price.monthlyHkd,
        ready: price.set && !!price.priceId,
      });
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
    const adminUsername = text(input.adminUsername, 20).toLowerCase();

    if (!centerName) return json(400, { error: "請填寫補習社名稱。" });
    if (!contactName) return json(400, { error: "請填寫聯絡人姓名。" });
    if (!EMAIL.test(email)) return json(400, { error: "請填寫有效電郵。" });
    if (!PHONE.test(phone)) return json(400, { error: "請填寫電話。" });
    if (!address) return json(400, { error: "請填寫地址。" });
    if (!seats) return json(400, { error: "請選擇學生座位數目。" });
    if (!USERNAME.test(adminUsername)) return json(400, { error: "管理員使用者名稱要用登入時的格式。" });

    const price = await priceFor(seats);
    if (!price.set || price.monthlyHkd === null) {
      return json(409, { error: "這個座位數目的每月價錢尚未設定。", set: false, seats });
    }
    if (!price.priceId) {
      return json(503, { error: "這個座位數目的每月訂閱尚未接上。", set: true, seats, monthlyHkd: price.monthlyHkd });
    }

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
