import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.airwallex.com";
const SITE = "https://www.playandlearnclub.org";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const PHONE = /^[0-9+()\-\s]{8,20}$/;
const PRICE_ID = /^pri_[A-Za-z0-9]+$/;
const PRODUCT_ID = /^prd_[A-Za-z0-9]+$/;
const CHECKOUT_ID = /^bco_[A-Za-z0-9]+$/;
const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]+$/;
const ITEM_ID = /^sit_[A-Za-z0-9]+$/;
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
// TEMPORARY TEST SKIP. Set to false, then remove the testskip action, before official launch.
const TEST_SKIP_PAYMENT = true;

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
    url + "/rest/v1/center_signups?id=eq." + id + "&select=id,center_name,seat_count,monthly_hkd,checkout_id,subscription_id,status,admin_username,site_slug,admin_password_once,credentials_shown_at,activated_at",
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

const RESERVED_SLUG = /^(abc-tutoring|unit[1-6]|practice|game|badges|profile|watch|account|terms|privacy|contact|pay|payment-return|studio|centers|assets|covers|oxford-6b|homepage-new|media-drafts|demo|home-eduhome|scripts|server|supabase|docs|test)$/;
const SLUG = /^[a-z][a-z0-9-]{1,40}$/;
const LETTERS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

function randomPassword() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const chars = [
    LETTERS[bytes[0] % LETTERS.length],
    DIGITS[bytes[1] % DIGITS.length],
  ];
  for (let i = 2; i < 12; i++) chars.push(ALL[bytes[i] % ALL.length]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[12 + (i % 12)] % (i + 1);
    const swap = chars[i];
    chars[i] = chars[j];
    chars[j] = swap;
  }
  return chars.join("");
}

function slugFromName(name: string) {
  let slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug || !/^[a-z]/.test(slug)) slug = "center-" + slug.replace(/^-+/, "");
  slug = slug.replace(/-+/g, "-").slice(0, 41).replace(/-+$/g, "");
  if (!SLUG.test(slug) || RESERVED_SLUG.test(slug) || slug === "abc-tutoring") slug = "center";
  return slug;
}

async function slugTaken(slug: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return true;
  const headers = { ...serviceHeaders(), Accept: "application/json" };
  const checks = [
    url + "/rest/v1/tutoring_centers?slug=eq." + encodeURIComponent(slug) + "&select=slug",
    url + "/rest/v1/center_signups?site_slug=eq." + encodeURIComponent(slug) + "&select=site_slug",
  ];
  for (const path of checks) {
    const response = await fetch(path, { headers }).catch(() => null);
    if (!response || !response.ok) return true;
    const rows = await response.json().catch(() => []);
    if (Array.isArray(rows) && rows.length) return true;
  }
  return false;
}

async function makeSlug(name: string) {
  const base = slugFromName(name);
  if (!(await slugTaken(base))) return base;
  for (let i = 2; i < 50; i++) {
    const next = (base.slice(0, 38) + "-" + i).replace(/-+/g, "-");
    if (SLUG.test(next) && !RESERVED_SLUG.test(next) && !(await slugTaken(next))) return next;
  }
  return "";
}

function seatPrefix(slug: string) {
  const raw = slug.replace(/-/g, "").slice(0, 10);
  return raw || "seat";
}

function seatUsername(prefix: string, seatNo: number, seats: number) {
  const pad = seats >= 100 ? 3 : 2;
  return prefix + "_p6_" + String(seatNo).padStart(pad, "0");
}

async function createLogin(username: string, password: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url || !USERNAME.test(username) || password.length < 6) return "";
  const response = await fetch(url + "/auth/v1/admin/users", {
    method: "POST",
    headers: serviceHeaders(),
    body: JSON.stringify({
      email: username + "@learners.localhost",
      password,
      email_confirm: true,
      user_metadata: { username },
    }),
  }).catch(() => null);
  if (!response) return "";
  const body = await response.json().catch(() => ({}));
  if (response.ok && body && body.id) return String(body.id);
  if (response.ok && body && body.user && body.user.id) return String(body.user.id);
  const lookup = await fetch(
    url + "/rest/v1/profiles?username=eq." + encodeURIComponent(username) + "&select=id",
    { headers: { ...serviceHeaders(), Accept: "application/json" } },
  ).catch(() => null);
  if (!lookup || !lookup.ok) return "";
  const rows = await lookup.json().catch(() => []);
  return Array.isArray(rows) && rows[0] && rows[0].id ? String(rows[0].id) : "";
}

async function restInsert(table: string, row: Record<string, unknown> | Record<string, unknown>[]) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return false;
  const response = await fetch(url + "/rest/v1/" + table, {
    method: "POST",
    headers: { ...serviceHeaders(), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  }).catch(() => null);
  return !!(response && response.ok);
}

async function restPatch(path: string, patch: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return false;
  const response = await fetch(url + "/rest/v1/" + path, {
    method: "PATCH",
    headers: serviceHeaders(),
    body: JSON.stringify(patch),
  }).catch(() => null);
  return !!(response && response.ok);
}

async function restRows(path: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!url) return [];
  const response = await fetch(url + "/rest/v1/" + path, {
    headers: { ...serviceHeaders(), Accept: "application/json" },
  }).catch(() => null);
  if (!response || !response.ok) return [];
  const rows = await response.json().catch(() => []);
  return Array.isArray(rows) ? rows as Record<string, unknown>[] : [];
}

async function runPool<T>(items: T[], limit: number, work: (item: T) => Promise<void>) {
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      await work(items[index]);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
}

function keepAlive(job: Promise<unknown>) {
  try {
    EdgeRuntime.waitUntil(job);
  } catch {
    job.catch(() => {});
  }
}

async function fillCenterSeats(slug: string, seats: number) {
  if (!SLUG.test(slug) || slug === "abc-tutoring" || !seats) return;
  const prefix = seatPrefix(slug);
  const existingSeats = await restRows(
    "tutoring_seats?center_slug=eq." + encodeURIComponent(slug) + "&select=seat_no,username,user_id,password",
  );
  const have = new Set(existingSeats.map((seat) => Number(seat.seat_no)));
  const missing: number[] = [];
  for (let n = 1; n <= seats; n++) {
    if (!have.has(n)) missing.push(n);
  }
  await runPool(missing, 6, async (n) => {
    let username = seatUsername(prefix, n, seats);
    if (await usernameTaken(username)) {
      username = "s" + crypto.randomUUID().replace(/-/g, "").slice(0, 8) + "_p6_" + String(n).padStart(seats >= 100 ? 3 : 2, "0");
      username = username.slice(0, 20);
    }
    const seatPassword = randomPassword();
    const userId = await createLogin(username, seatPassword);
    await restInsert("tutoring_seats", {
      center_slug: slug,
      seat_no: n,
      student_name: "",
      notes: "",
      username,
      password: seatPassword,
      password_visible: true,
      password_set: true,
      user_id: userId || null,
      level: "p6",
    });
  });

  const readySeats = await restRows(
    "tutoring_seats?center_slug=eq." + encodeURIComponent(slug) + "&select=seat_no,user_id",
  );
  const unfinished = readySeats.filter((seat) => !seat.user_id);
  await runPool(unfinished, 6, async (seat) => {
    const full = await restRows(
      "tutoring_seats?center_slug=eq." + encodeURIComponent(slug) +
        "&seat_no=eq." + Number(seat.seat_no) + "&select=username,password",
    );
    const username = String(full[0] && full[0].username || "");
    const seatPassword = String(full[0] && full[0].password || "");
    if (!username || !seatPassword) return;
    const userId = await createLogin(username, seatPassword);
    if (userId) {
      await restPatch(
        "tutoring_seats?center_slug=eq." + encodeURIComponent(slug) + "&seat_no=eq." + Number(seat.seat_no),
        { user_id: userId, password_set: true },
      );
    }
  });
}

async function activatePaidCenter(row: Record<string, unknown>) {
  const signupId = String(row.id || "");
  const centerName = String(row.center_name || "").trim();
  const adminUsername = String(row.admin_username || "").trim().toLowerCase();
  const seats = seatsOf(row.seat_count);
  if (!SIGNUP_ID.test(signupId) || !centerName || !USERNAME.test(adminUsername) || !seats) {
    return { ok: false, slug: "", password: "" };
  }
  if (String(row.site_slug || "") === "abc-tutoring") {
    return { ok: false, slug: "", password: "" };
  }

  let slug = String(row.site_slug || "");
  if (!SLUG.test(slug) || slug === "abc-tutoring") {
    slug = await makeSlug(centerName);
    if (!slug) return { ok: false, slug: "", password: "" };
    await updateSignup(signupId, { site_slug: slug });
  }

  let password = String(row.admin_password_once || "");
  const alreadyShown = !!row.credentials_shown_at;
  if (!password && !alreadyShown) password = randomPassword();
  let adminId = "";
  if (password) {
    adminId = await createLogin(adminUsername, password);
    const url = Deno.env.get("SUPABASE_URL") || "";
    if (adminId && url) {
      await fetch(url + "/auth/v1/admin/users/" + adminId, {
        method: "PUT",
        headers: serviceHeaders(),
        body: JSON.stringify({ password }),
      }).catch(() => null);
    }
    if (!alreadyShown) await updateSignup(signupId, { admin_password_once: password });
  } else {
    const existingAdmin = await restRows(
      "profiles?username=eq." + encodeURIComponent(adminUsername) + "&select=id",
    );
    adminId = existingAdmin[0] ? String(existingAdmin[0].id || "") : "";
  }
  if (!adminId) return { ok: false, slug, password: "" };

  const existingCenter = await restRows(
    "tutoring_centers?slug=eq." + encodeURIComponent(slug) + "&select=slug",
  );
  if (!existingCenter.length) {
    const saved = await restInsert("tutoring_centers", {
      slug,
      admin_username: adminUsername,
      seat_count: seats,
      display_name: centerName.slice(0, 80),
      logo_url: "",
      purchased_level: "p6",
    });
    if (!saved) return { ok: false, slug, password: "" };
  }

  await updateSignup(signupId, {
    site_slug: slug,
    activated_at: new Date().toISOString(),
    admin_password_once: alreadyShown ? null : password,
  });
  return { ok: true, slug, password: alreadyShown ? "" : password };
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
  const token = card && card.tokenized_card && typeof card.tokenized_card === "object"
    ? card.tokenized_card as Record<string, unknown>
    : null;
  const brand = cardBrandLabel(card && card.brand) || cardBrandLabel(token && token.brand);
  const last4 = String((card && card.last4) || (token && token.last4) || "");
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

async function signedInTeacher(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ||
    req.headers.get("apikey") ||
    "";
  if (!url || !anon) return null;
  const userResponse = await fetch(url + "/auth/v1/user", {
    headers: { apikey: anon, Authorization: auth },
  }).catch(() => null);
  if (!userResponse || !userResponse.ok) return null;
  const user = await userResponse.json().catch(() => null);
  const userId = String(user && user.id || "");
  if (!userId) return null;
  const profiles = await restRows(
    "profiles?id=eq." + encodeURIComponent(userId) + "&select=username",
  );
  const username = String(profiles[0] && profiles[0].username || "").trim().toLowerCase();
  if (!USERNAME.test(username)) return null;
  const centers = await restRows(
    "tutoring_centers?admin_username=eq." + encodeURIComponent(username) +
      "&select=slug,admin_username,seat_count,display_name,purchased_level",
  );
  const center = centers[0];
  if (!center || String(center.slug || "") === "abc-tutoring") return null;
  const signups = await restRows(
    "center_signups?site_slug=eq." + encodeURIComponent(String(center.slug)) +
      "&status=eq.paid&select=id,seat_count,monthly_hkd,checkout_id,subscription_id,site_slug",
  );
  return {
    slug: String(center.slug),
    seats: Number(center.seat_count) || 0,
    level: String(center.purchased_level || "p6"),
    signup: signups[0] || null,
  };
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
    return "No extra charge now. From the next monthly bill the plan is " + next + ".";
  }
  if (total > 0) {
    return "You will be charged " + hkdText(total) +
      " now for the rest of this month. From the next monthly bill the plan is " + next + ".";
  }
  return "Airwallex will credit " + hkdText(Math.abs(total)) +
    " for unused time this month. From the next monthly bill the plan is " + next + ".";
}

async function manageBody(teacher: {
  slug: string;
  seats: number;
  level: string;
  signup: Record<string, unknown> | null;
}) {
  const seats = seatsOf(teacher.seats) || teacher.seats;
  const plan = PLANS[seats] || null;
  const monthlyHkd = plan ? plan.monthly : money(teacher.signup && teacher.signup.monthly_hkd);
  const subscriptionId = String(teacher.signup && teacher.signup.subscription_id || "");
  const base = {
    slug: teacher.slug,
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
    note: "",
  };
  if (!SUBSCRIPTION_ID.test(subscriptionId)) {
    return {
      ...base,
      statusLabel: "No Airwallex subscription",
      nextRenewalText: "No renewal date",
      showCard: false,
      cardText: "",
      statusText: "This center does not have an Airwallex subscription on file.",
      note: "The current plan is shown here. There is no payment card on file, and no renewal date. Seats cannot be changed, and there is no subscription to cancel.",
    };
  }
  const found = await airwallexGet("/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId));
  if (!found.ok || !found.body.id) {
    airwallexFail("retrieve subscription", found.status, found.body);
    return {
      ...base,
      hasSubscription: true,
      statusLabel: "Could not load",
      nextRenewalText: "No renewal date",
      showCard: false,
      statusText: "The Airwallex subscription could not be loaded.",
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
  let statusText = "The monthly subscription is active.";
  let nextRenewalText = renewal || "No renewal date";
  if (cancelAtPeriodEnd) {
    statusLabel = until ? "Stops on " + until : "Stops at the end of this month";
    statusText = until
      ? "This subscription will stop on " + until + ". The site stays open through the month already paid."
      : "This subscription will stop at the end of the month already paid. The site stays open until then.";
    nextRenewalText = until
      ? "No further renewal. The site stays open through " + until + "."
      : "No further renewal. The site stays open through the month already paid.";
  } else if (status === "CANCELLED") {
    statusLabel = "Cancelled";
    statusText = "This subscription is cancelled.";
    nextRenewalText = "No renewal date";
  } else if (status === "UNPAID") {
    statusLabel = "Payment failed";
    statusText = "The latest monthly payment did not go through.";
  } else if (status === "PENDING") {
    statusLabel = "Not started yet";
    statusText = "This subscription has not started yet.";
  } else if (status === "IN_TRIAL") {
    statusLabel = "Active";
    statusText = "The monthly subscription is active.";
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
    note: "Students unlock only P6 and cannot switch level.",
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
      let siteUrl = "";
      let adminUsername = "";
      let adminPassword = "";
      let activated = false;
      if (paid) {
        const opened = await activatePaidCenter(row).catch((error) => {
          console.error("center activation failed", error instanceof Error ? error.message : "error");
          return { ok: false, slug: "", password: "" };
        });
        activated = !!opened.ok;
        if (opened.slug) siteUrl = SITE + "/" + opened.slug + "/";
        if (opened.ok && opened.slug) {
          keepAlive(fillCenterSeats(opened.slug, seatsOf(row.seat_count)).catch((error) => {
            console.error("center seats failed", error instanceof Error ? error.message : "error");
          }));
        }
        adminUsername = String(row.admin_username || "");
        const shown = !!row.credentials_shown_at;
        if (activated && opened.password && !shown) {
          adminPassword = opened.password;
          await updateSignup(signupId, {
            credentials_shown_at: new Date().toISOString(),
            admin_password_once: null,
          });
        }
      }
      return json(200, {
        centerName: String(row.center_name || ""),
        seats: Number(row.seat_count) || 0,
        monthlyHkd: money(row.monthly_hkd),
        paid,
        testSkip: paid && !CHECKOUT_ID.test(checkoutId),
        subscriptionId: paid ? subscriptionId : "",
        activated,
        siteUrl,
        adminUsername: paid ? adminUsername : "",
        adminPassword,
      });
    }

    // TEMPORARY TEST SKIP. Remove this whole action before official launch.
    if (action === "testskip") {
      if (!TEST_SKIP_PAYMENT) return json(404, { error: "這個動作不可用。" });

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
      if (slugFromName(centerName) === "abc-tutoring") {
        return json(400, { error: "這個名稱不可用。" });
      }

      const plan = PLANS[seats];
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
        monthly_hkd: plan.monthly,
        status: "paid",
      });
      if (!signupId) return json(500, { error: "登記未能保存。請稍後再試。" });
      return json(200, { signup: signupId, testSkip: true });
    }
    // END TEMPORARY TEST SKIP

    if (action === "manage" || action === "preview" || action === "changeseats" || action === "cancel" || action === "keep") {
      const teacher = await signedInTeacher(req);
      if (!teacher) return json(401, { error: "Sign in with the center teacher account." });
      const snapshot = await manageBody(teacher);

      if (action === "manage") return json(200, snapshot);

      if (!snapshot.hasSubscription) {
        return json(409, {
          error: action === "cancel" || action === "keep"
            ? "This center does not have an Airwallex subscription to cancel."
            : "This center does not have an Airwallex subscription, so the seat count cannot be changed.",
        });
      }
      if (snapshot.statusText === "The Airwallex subscription could not be loaded.") {
        return json(502, { error: "The Airwallex subscription could not be loaded. Please try again." });
      }

      const subscriptionId = String(teacher.signup && teacher.signup.subscription_id || "");

      if (action === "cancel") {
        if (!snapshot.canCancel) {
          return json(409, { error: snapshot.cancelAtPeriodEnd
            ? "This subscription is already set to stop at the end of the paid month."
            : "This subscription cannot be cancelled from this page." });
        }
        const updated = await airwallexPost(
          "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/update",
          { request_id: crypto.randomUUID(), cancel_at_period_end: true },
        );
        if (!updated.ok || updated.body.cancel_at_period_end !== true) {
          airwallexFail("cancel at period end", updated.status, updated.body);
          return json(502, { error: "The subscription could not be cancelled. Please try again." });
        }
        const next = await manageBody(teacher);
        const until = periodEndText(next.periodEndsAt);
        return json(200, {
          ...next,
          doneText: until
            ? "The subscription will stop on " + until + ". The site stays open through the month already paid."
            : "The subscription will stop at the end of the month already paid. The site stays open until then.",
        });
      }

      if (action === "keep") {
        if (!snapshot.cancelAtPeriodEnd) {
          return json(409, { error: "This subscription is not set to cancel." });
        }
        const updated = await airwallexPost(
          "/api/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId) + "/update",
          { request_id: crypto.randomUUID(), cancel_at_period_end: false },
        );
        if (!updated.ok || updated.body.cancel_at_period_end === true) {
          airwallexFail("keep subscription", updated.status, updated.body);
          return json(502, { error: "The subscription could not be kept. Please try again." });
        }
        const next = await manageBody(teacher);
        return json(200, { ...next, doneText: "The subscription will continue." });
      }

      const nextSeats = seatsOf(input.seats);
      if (!nextSeats) return json(400, { error: "Choose 10, 20, 50, 100, or 200 seats." });
      if (nextSeats === snapshot.seats) return json(400, { error: "That is already the current seat count." });
      if (!snapshot.canChange) return json(409, { error: "The seat count cannot be changed on this subscription." });

      await ensureBillingPrices().catch((error) => {
        console.error("ensure billing prices failed", error instanceof Error ? error.message : "error");
      });
      const price = await priceFor(nextSeats);
      if (!price.priceId) {
        return json(503, { error: "That seat plan is not connected for monthly billing yet." });
      }
      const items = await subscriptionItems(subscriptionId);
      if (!items.length) {
        return json(502, { error: "The current Airwallex plan could not be read. Seats were not changed." });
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
        return json(502, { error: "The charge for that seat count could not be checked. Seats were not changed." });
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
        return json(502, { error: "The seat count could not be changed. The current plan is unchanged." });
      }
      const savedCenter = await restPatch(
        "tutoring_centers?slug=eq." + encodeURIComponent(teacher.slug),
        { seat_count: nextSeats },
      );
      if (teacher.signup && teacher.signup.id) {
        await updateSignup(String(teacher.signup.id), {
          seat_count: nextSeats,
          monthly_hkd: price.monthlyHkd,
        });
      }
      if (!savedCenter) {
        return json(500, { error: "The subscription was updated, but the seat count on the site could not be saved. Please try again." });
      }
      if (nextSeats > snapshot.seats) {
        keepAlive(fillCenterSeats(teacher.slug, nextSeats).catch((error) => {
          console.error("center seats failed", error instanceof Error ? error.message : "error");
        }));
      }
      teacher.seats = nextSeats;
      if (teacher.signup) {
        teacher.signup.seat_count = nextSeats;
        teacher.signup.monthly_hkd = price.monthlyHkd;
      }
      const next = await manageBody(teacher);
      return json(200, {
        ...next,
        doneText: "The center now has " + nextSeats + " P6 seats. " + previewText,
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
