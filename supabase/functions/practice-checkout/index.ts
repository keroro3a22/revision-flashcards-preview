import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.airwallex.com";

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

function publishableKey() {
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.default === "string") return parsed.default;
    } catch (_error) {
      /* The legacy anon key is the fallback. */
    }
  }
  return Deno.env.get("SUPABASE_ANON_KEY") || "";
}

const plansSource = "/* Prices for the parent payment page. One unit, the rest of this book, or through the school year. */\n(function (root, factory) {\n  var api = factory();\n  if (typeof module === 'object' && module.exports) module.exports = api;\n  if (root) root.PayPlans = api;\n})(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n  var UNIT = 38;\n  var SEMESTER = 128;\n  var SEMESTER_EACH = 21;\n  var YEAR = 168;\n  var YEAR_EACH = 14;\n  var CODE = 15;\n  var WELCOME = 'WELCOME';\n  var INVITE = 'FRIEND';\n\n  function format(amount) {\n    var n = Math.round(Number(amount) * 100) / 100;\n    if (!isFinite(n)) return 'HK$0';\n    return 'HK$' + n.toFixed(2).replace(/\\.00$/, '').replace(/(\\.\\d)0$/, '$1');\n  }\n\n  function afterCoupon(pay, units, off) {\n    var cut = Math.round(Number(off) * 100) / 100;\n    if (!isFinite(cut) || cut < 0) cut = 0;\n    var next = Math.round((Number(pay) - cut) * 100) / 100;\n    if (!isFinite(next) || next < 0) next = 0;\n    var count = Math.round(Number(units) || 0);\n    return {\n      pay: next,\n      each: count ? Math.round((next / count) * 100) / 100 : 0\n    };\n  }\n\n  function plan(partial) {\n    var units = partial.units;\n    var pay = Math.round(Number(partial.pay) * 100) / 100;\n    return {\n      id: partial.id,\n      title: partial.title,\n      available: partial.available !== false,\n      units: units,\n      pay: pay,\n      each: units ? Math.round((pay / units) * 100) / 100 : 0,\n      list: partial.list,\n      unitTotal: UNIT * units,\n      deductUnits: partial.deductUnits || 0,\n      deductAmount: partial.deductAmount || 0,\n      reviewUnits: partial.reviewUnits || 0,\n      aheadUnits: partial.aheadUnits || 0,\n      priceHeld: !!partial.priceHeld\n    };\n  }\n\n  function bestId(plans) {\n    var best = null;\n    plans.forEach(function (item) {\n      if (!best || item.each < best.each - 0.001 || (Math.abs(item.each - best.each) < 0.001 && item.pay > best.pay)) best = item;\n    });\n    return best ? best.id : '';\n  }\n\n  function describe(input) {\n    var source = input || {};\n    var count = Math.round(Number(source.unitsInTerm) || 0);\n    var two = !!source.hasTwoBooks;\n    var ready = count === 6 && two;\n    var start = Math.round(Number(source.start) || 1);\n    if (start < 1) start = 1;\n    if (start > 6) start = 6;\n    var second = source.term === 'second';\n    var left = 6 - start + 1;\n    var skipped = start - 1;\n    var plans = [];\n    var hint = '';\n\n    if (!ready) {\n      return { ready: false, start: start, left: 0, bestId: '', hint: '', plans: plans };\n    }\n\n    plans.push(plan({\n      id: 'unit',\n      title: '這一個單元',\n      units: 1,\n      pay: UNIT,\n      list: UNIT\n    }));\n\n    if (left > 1) {\n      plans.push(plan({\n        id: 'semester',\n        title: '用到該書最後',\n        units: left,\n        pay: SEMESTER - skipped * SEMESTER_EACH,\n        list: SEMESTER,\n        deductUnits: skipped,\n        deductAmount: skipped * SEMESTER_EACH\n      }));\n    }\n\n    if (!second) {\n      var deduct = skipped * YEAR_EACH;\n      var base = YEAR - deduct;\n      var priceHeld = base < SEMESTER;\n      if (priceHeld) base = SEMESTER;\n      plans.push(plan({\n        id: 'year',\n        title: '用到學年尾',\n        units: left + 6,\n        pay: base,\n        list: YEAR,\n        deductUnits: skipped,\n        deductAmount: priceHeld ? 0 : deduct,\n        aheadUnits: 6,\n        priceHeld: priceHeld\n      }));\n    }\n\n    if (left === 1) hint = second ? '這個學期只剩一個單元。' : '這個學期只剩一個單元。全年計畫包括下學期。';\n\n    return {\n      ready: true,\n      start: start,\n      left: left,\n      bestId: bestId(plans),\n      hint: hint,\n      plans: plans\n    };\n  }\n\n  return {\n    UNIT: UNIT,\n    SEMESTER: SEMESTER,\n    YEAR: YEAR,\n    CODE: CODE,\n    WELCOME: WELCOME,\n    INVITE: INVITE,\n    format: format,\n    afterCoupon: afterCoupon,\n    describe: describe\n  };\n});\n";
const quoteSource = "/* The price for a practice plan. The browser can show it. The server charges it. */\n(function (root, factory) {\n  var api = factory(function () {\n    if (root && root.PayPlans && root.PayPlans.describe) return root.PayPlans;\n    if (typeof module === 'object' && module && typeof module.require === 'function') {\n      return module.require('./pay-plans.js');\n    }\n    return null;\n  });\n  if (typeof module === 'object' && module && module.exports) module.exports = api;\n  if (root) root.PracticeQuote = api;\n})(typeof globalThis !== 'undefined' ? globalThis : this, function (loadPlans) {\n  function fail(message, status) {\n    var error = new Error(message);\n    error.status = status;\n    return error;\n  }\n\n  function quote(input) {\n    var plans = loadPlans();\n    if (!plans || !plans.describe) throw fail('Prices are missing.', 500);\n    var body = input || {};\n    var oxford = body.book === 'oxford' && body.series === 'oxford' && (body.level === 'p5' || body.level === 'p6');\n    var elect = body.book === 'longman' && body.series === 'elect' && (body.level === 'p5' || body.level === 'p6');\n    if (!oxford && !elect) {\n      throw fail('這本書未有收費預覽。', 400);\n    }\n    var term = body.term === 'second' ? 'second' : 'first';\n    var quoteResult = plans.describe({\n      unitsInTerm: 6,\n      hasTwoBooks: true,\n      term: term,\n      start: body.start,\n      welcomeCode: body.welcomeCode,\n      inviteCode: body.inviteCode\n    });\n    if (!quoteResult.ready) throw fail('這本書未有收費預覽。', 400);\n    var plan = null;\n    (quoteResult.plans || []).forEach(function (item) {\n      if (item.id === body.plan) plan = item;\n    });\n    if (!plan) throw fail('請再揀一個計畫。', 400);\n    var amount = Math.round(Number(plan.pay) * 100) / 100;\n    var list = Math.round(Number(plan.list) * 100) / 100;\n    if (!isFinite(amount) || amount <= 0 || !isFinite(list) || list <= 0) throw fail('這個計畫未有價錢。', 400);\n    return {\n      amount: amount,\n      list: list,\n      title: plan.title,\n      plan: plan.id,\n      term: term,\n      start: quoteResult.start,\n      currency: 'HKD',\n      book: body.book,\n      series: body.series,\n      level: body.level === 'p5' ? 'p5' : 'p6'\n    };\n  }\n\n  return { quote: quote };\n});\n";

function loadQuote() {
  const run = new Function("module", "exports", plansSource + "\n" + quoteSource);
  const holder: { exports: { quote?: (input: Record<string, unknown>) => Quote } } = { exports: {} };
  run(holder, holder.exports);
  if (!holder.exports.quote) throw new Error("Prices are missing.");
  return holder.exports.quote;
}

type Quote = {
  amount: number;
  list: number;
  title: string;
  plan: string;
  term: string;
  start: number;
  currency: string;
  book: string;
  series: string;
  level?: string;
};

function moneyOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 99999999.99) return null;
  return n;
}

function currencyOrNull(value: unknown): string | null {
  const text = String(value ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(text) ? text : null;
}

function planNameOrNull(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text || text === "-" || text.length > 40) return null;
  return text;
}

function hkd(value: number): string {
  return "HK$" + value.toFixed(2);
}

const quotePractice = loadQuote();

async function signedIn(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(\S+)$/);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = publishableKey();
  if (!match || !url || !key) return "";
  const response = await fetch(url + "/auth/v1/user", {
    headers: { apikey: key, Authorization: "Bearer " + match[1] },
  });
  if (!response.ok) return "";
  const body = await response.json().catch(() => ({}));
  const id = String(body.id || "");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : "";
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

async function offers(req: Request) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = publishableKey();
  const header = req.headers.get("Authorization") || "";
  if (!url || !key || !header) return { welcome: 0, invite: 0 };
  const response = await fetch(url + "/rest/v1/rpc/practice_offers", {
    method: "POST",
    headers: { apikey: key, Authorization: header, "content-type": "application/json" },
    body: "{}",
  });
  if (!response.ok) return { welcome: 0, invite: 0 };
  return await response.json();
}

async function settle(payer: string, body: { id?: string; amount?: unknown; currency?: unknown; metadata?: Record<string, string> }) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const meta = body.metadata || {};
  if (!url || !service || !payer || !body.id) return false;
  const saved = await fetch(url + "/rest/v1/rpc/practice_settle", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      payment_id: body.id,
      payer,
      coupon: String(meta.coupon || ""),
      friend_code: String(meta.friend || ""),
      live: meta.mode === "live",
      book: String(meta.book || ""),
      series: String(meta.series || ""),
      level: String(meta.level || "p6"),
      term: String(meta.term || ""),
      plan: String(meta.plan || ""),
      start_unit: Math.round(Number(meta.start) || 0),
      amount_charged: moneyOrNull(body.amount),
      currency: currencyOrNull(body.currency),
      plan_name: planNameOrNull(meta.plan_name),
      list_price: moneyOrNull(meta.list_price),
      coupon_amount: moneyOrNull(meta.coupon_amount),
    }),
  }).then(async function (response) {
    if (!response.ok) return false;
    const granted = await response.json().catch(() => false);
    return granted === true;
  }).catch(() => false);
  return saved;
}

async function priced(req: Request, input: Record<string, unknown>) {
  const quoted = quotePractice(input);
  const listPrice = moneyOrNull(quoted.list);
  const planName = planNameOrNull(quoted.title);
  if (listPrice === null || listPrice <= 0 || !planName) {
    const error = new Error("這個計畫未有價錢。");
    (error as Error & { status?: number }).status = 400;
    throw error;
  }
  const kind = input.coupon === "welcome" || input.coupon === "invite" || input.coupon === "friend" ? input.coupon : "";
  const friend = String(input.friendCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (!kind) return { quoted, coupon: "", friend, listPrice, couponAmount: 0, planName };
  const bag = await offers(req);
  const count = kind === "welcome" ? Number(bag.welcome) : kind === "friend" ? Number(bag.friend) : Number(bag.invite);
  if (!(count >= 1)) {
    const error = new Error("這張優惠券用不了。");
    (error as Error & { status?: number }).status = 400;
    throw error;
  }
  const saved = Number(bag.off);
  const cut = Number.isFinite(saved) && saved >= 0 && saved <= 35 ? Math.round(saved * 100) / 100 : 15;
  const amount = Math.round((quoted.amount - cut) * 100) / 100;
  if (!isFinite(amount) || amount <= 0) {
    const error = new Error("這個計畫未有價錢。");
    (error as Error & { status?: number }).status = 400;
    throw error;
  }
  return { quoted: { ...quoted, amount }, coupon: kind, friend, listPrice, couponAmount: cut, planName };
}

async function createIntent(
  quoted: Quote,
  coupon: string,
  friend: string,
  payer: string,
  facts: { listPrice: number; couponAmount: number; planName: string },
) {
  const access = await airwallexToken();
  const response = await fetch(API + "/api/v1/pa/payment_intents/create", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify({
      request_id: crypto.randomUUID(),
      amount: quoted.amount,
      currency: quoted.currency,
      merchant_order_id: "practice-" + quoted.plan + "-" + quoted.term + "-" + quoted.start + "-" + Date.now(),
      descriptor: "Practice",
      metadata: {
        kind: "practice",
        mode: "live",
        payer,
        plan: quoted.plan,
        book: quoted.book,
        series: quoted.series,
        level: quoted.level === "p5" ? "p5" : "p6",
        term: quoted.term,
        start: String(quoted.start),
        coupon: coupon || "-",
        friend: friend || "-",
        plan_name: facts.planName,
        list_price: facts.listPrice.toFixed(2),
        coupon_amount: facts.couponAmount.toFixed(2),
      },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id || !body.client_secret) {
    console.error("airwallex intent failed", response.status);
    const error = new Error("付款未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  return {
    intentId: body.id,
    clientSecret: body.client_secret,
    currency: quoted.currency,
    countryCode: "HK",
    amount: quoted.amount,
    title: quoted.title,
    env: "prod",
  };
}

async function paymentFacts(payer: string, id: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !service || !payer || !id) return null;
  const response = await fetch(url + "/rest/v1/rpc/practice_payment_facts", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "content-type": "application/json",
    },
    body: JSON.stringify({ payment_id: id, payer }),
  }).catch(() => null);
  if (!response || !response.ok) return null;
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== "object") return null;
  return body as {
    amount_charged?: unknown;
    currency?: unknown;
    plan_name?: unknown;
    list_price?: unknown;
    coupon_amount?: unknown;
  };
}

async function isEditor(req: Request) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = publishableKey();
  const header = req.headers.get("Authorization") || "";
  if (!url || !key || !header) return false;
  const response = await fetch(url + "/rest/v1/rpc/is_content_editor", {
    method: "POST",
    headers: { apikey: key, Authorization: header, "content-type": "application/json" },
    body: "{}",
  }).catch(() => null);
  if (!response || !response.ok) return false;
  const body = await response.json().catch(() => false);
  return body === true;
}

async function usernameOf(userId: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !service || !/^[0-9a-f-]{36}$/i.test(userId)) return "";
  const response = await fetch(
    url + "/rest/v1/profiles?id=eq." + userId + "&select=username",
    {
      headers: {
        apikey: service,
        Authorization: "Bearer " + service,
        Accept: "application/json",
      },
    },
  ).catch(() => null);
  if (!response || !response.ok) return "";
  const rows = await response.json().catch(() => []);
  const name = Array.isArray(rows) && rows[0] ? String(rows[0].username || "") : "";
  return /^[a-z][a-z0-9_]{2,19}$/.test(name) ? name : "";
}

async function intentStatus(req: Request, payer: string, id: string, invoiceOnly = false) {
  if (!/^int_[A-Za-z0-9]+$/.test(id)) return json(400, { error: "這次付款沒有編號。所選練習未打開。" });
  if (invoiceOnly && !(await isEditor(req))) return json(403, { error: "This account cannot see orders." });
  const access = await airwallexToken();
  const response = await fetch(API + "/api/v1/pa/payment_intents/" + id, {
    headers: { Authorization: "Bearer " + access },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.metadata || body.metadata.kind !== "practice") {
    return json(404, { error: "找不到這次付款。所選練習未打開。" });
  }
  const paid = body.status === "SUCCEEDED";
  const owner = String(body.metadata.payer || "");
  const ownerId = /^[0-9a-f-]{36}$/i.test(owner) ? owner : "";
  const viewing = !!(paid && ownerId && ownerId !== payer && (invoiceOnly || await isEditor(req)));
  const forEditor = invoiceOnly || viewing;
  const opened = paid && !forEditor ? await settle(payer, body) : false;
  const stored = paid ? await paymentFacts(forEditor ? ownerId : payer, String(body.id || id)) : null;
  const account = forEditor ? await usernameOf(ownerId) : "";
  const recorded = forEditor ? stored != null : opened;
  const planTitles: Record<string, string> = {
    unit: "這一個單元",
    semester: "用到該書最後",
    year: "用到學年尾",
  };
  const storedCharged = moneyOrNull(stored && stored.amount_charged);
  const storedList = moneyOrNull(stored && stored.list_price);
  const storedCoupon = moneyOrNull(stored && stored.coupon_amount);
  const metaList = forEditor ? moneyOrNull(body.metadata.list_price) : null;
  const metaCoupon = forEditor ? moneyOrNull(body.metadata.coupon_amount) : null;
  const listPrice = storedList != null ? storedList : metaList;
  const couponPrice = storedCoupon != null ? storedCoupon : (metaCoupon != null && metaCoupon > 0 ? metaCoupon : null);
  const amount = storedCharged != null ? storedCharged : Math.round(Number(body.amount) * 100) / 100;
  const plan = String(body.metadata.plan || "");
  const planName = planNameOrNull(stored && stored.plan_name) || planTitles[plan] || "";
  const currency = currencyOrNull(stored && stored.currency) || "";
  const term = body.metadata.term === "second" ? "second" : "first";
  const termName = term === "second" ? "Book B（下學期）" : "Book A（上學期）";
  const start = String(body.metadata.start || "");
  const book = String(body.metadata.book || "");
  const series = String(body.metadata.series || "");
  const level = String(body.metadata.level || "p6");
  const editionName = series === "elect" ? "2nd edition" : "1st edition";
  return json(200, {
    id: body.id,
    status: body.status || "",
    paid: recorded,
    message: recorded
      ? "已收到款項。所選練習已打開。"
      : paid
        ? "已收到款項。所選練習未打開。"
        : "付款未完成。所選練習未打開。",
    invoice: paid ? {
      number: body.id,
      amount: Number.isFinite(amount) ? hkd(amount) : "",
      currency: currency,
      listPrice: listPrice != null ? hkd(listPrice) : "",
      couponAmount: couponPrice != null ? hkd(couponPrice) : "",
      item: planName ? "練習 · " + planName : "練習",
      edition: editionName,
      book: book,
      series: series,
      level: level,
      plan: plan,
      term: term,
      start: start,
      scope: start ? termName + "，由單元 " + start + " 開始" : termName,
      paidAt: body.updated_at || body.created_at || "",
      account: account,
      keepAccount: forEditor,
      forEditor: forEditor,
      note: recorded
        ? "已收到款項。所選練習已打開。"
        : "已收到款項。所選練習未打開。",
    } : null,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "這個動作不可用。" });
  try {
    const payer = await signedIn(req);
    if (!payer) return json(403, { error: "請先登入，才能付款。" });
    const raw = await req.text();
    if (raw.length > 4000) return json(400, { error: "這次付款未能讀取。" });
    const input = JSON.parse(raw || "{}");
    if (input && input.id && !input.plan) {
      return await intentStatus(req, payer, String(input.id), input.invoice === true);
    }
    const sale = await priced(req, input);
    return json(200, await createIntent(sale.quoted, sale.coupon, sale.friend, payer, {
      listPrice: sale.listPrice,
      couponAmount: sale.couponAmount,
      planName: sale.planName,
    }));
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "付款未能打開。請稍後再試。";
    return json(status, { error: message });
  }
});
