import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const API = "https://api.sandbox.airwallex.com";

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

const plansSource = "/* Prices for the parent payment page. One unit, the rest of this book, or through the school year. */\n(function (root, factory) {\n  var api = factory();\n  if (typeof module === 'object' && module.exports) module.exports = api;\n  if (root) root.PayPlans = api;\n})(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n  var UNIT = 38;\n  var SEMESTER = 128;\n  var SEMESTER_EACH = 21;\n  var YEAR = 168;\n  var YEAR_EACH = 14;\n  var CODE = 15;\n  var WELCOME = 'WELCOME';\n  var INVITE = 'FRIEND';\n\n  function format(amount) {\n    var n = Math.round(Number(amount) * 100) / 100;\n    if (!isFinite(n)) return 'HK$0';\n    return 'HK$' + n.toFixed(2).replace(/\\.00$/, '').replace(/(\\.\\d)0$/, '$1');\n  }\n\n  function codeKind(value, kind) {\n    var text = String(value || '').trim().toUpperCase();\n    if (!text) return 'empty';\n    if (kind === 'welcome') return text === WELCOME ? 'ok' : 'bad';\n    if (text === WELCOME) return 'welcome';\n    return text === INVITE ? 'ok' : 'bad';\n  }\n\n  function plan(partial) {\n    var units = partial.units;\n    var pay = Math.round(Number(partial.pay) * 100) / 100;\n    return {\n      id: partial.id,\n      title: partial.title,\n      available: partial.available !== false,\n      units: units,\n      pay: pay,\n      each: units ? Math.round((pay / units) * 100) / 100 : 0,\n      list: partial.list,\n      unitTotal: UNIT * units,\n      deductUnits: partial.deductUnits || 0,\n      deductAmount: partial.deductAmount || 0,\n      reviewUnits: partial.reviewUnits || 0,\n      aheadUnits: partial.aheadUnits || 0,\n      welcomeOff: partial.welcomeOff || 0,\n      inviteOff: partial.inviteOff || 0,\n      priceHeld: !!partial.priceHeld\n    };\n  }\n\n  function bestId(plans) {\n    var best = null;\n    plans.forEach(function (item) {\n      if (!best || item.each < best.each - 0.001 || (Math.abs(item.each - best.each) < 0.001 && item.pay > best.pay)) best = item;\n    });\n    return best ? best.id : '';\n  }\n\n  function describe(input) {\n    var source = input || {};\n    var count = Math.round(Number(source.unitsInTerm) || 0);\n    var two = !!source.hasTwoBooks;\n    var ready = count === 6 && two;\n    var start = Math.round(Number(source.start) || 1);\n    if (start < 1) start = 1;\n    if (start > 6) start = 6;\n    var second = source.term === 'second';\n    var left = 6 - start + 1;\n    var skipped = start - 1;\n    var welcome = codeKind(source.welcomeCode, 'welcome');\n    var invite = codeKind(source.inviteCode, 'invite');\n    var plans = [];\n    var hint = '';\n\n    if (!ready) {\n      return { ready: false, start: start, left: 0, welcome: welcome, invite: invite, bestId: '', hint: '', plans: plans };\n    }\n\n    plans.push(plan({\n      id: 'unit',\n      title: '\u9019\u4e00\u500b\u55ae\u5143',\n      units: 1,\n      pay: UNIT,\n      list: UNIT\n    }));\n\n    var welcomeOff = welcome === 'ok' ? CODE : 0;\n    if (left > 1) {\n      plans.push(plan({\n        id: 'semester',\n        title: '\u7528\u5230\u5b78\u671f\u5c3e',\n        units: left,\n        pay: SEMESTER - skipped * SEMESTER_EACH - welcomeOff,\n        list: SEMESTER,\n        deductUnits: skipped,\n        deductAmount: skipped * SEMESTER_EACH,\n        welcomeOff: welcomeOff\n      }));\n    }\n\n    if (!second) {\n      var inviteOff = invite === 'ok' ? CODE : 0;\n      var deduct = skipped * YEAR_EACH;\n      var base = YEAR - deduct;\n      var priceHeld = base < SEMESTER;\n      if (priceHeld) base = SEMESTER;\n      plans.push(plan({\n        id: 'year',\n        title: '\u7528\u5230\u5b78\u5e74\u5c3e',\n        units: left + 6,\n        pay: base - welcomeOff - inviteOff,\n        list: YEAR,\n        deductUnits: skipped,\n        deductAmount: priceHeld ? 0 : deduct,\n        aheadUnits: 6,\n        welcomeOff: welcomeOff,\n        inviteOff: inviteOff,\n        priceHeld: priceHeld\n      }));\n    }\n\n    if (left === 1) hint = second ? '\u9019\u500b\u5b78\u671f\u53ea\u5269\u4e00\u500b\u55ae\u5143\u3002' : '\u9019\u500b\u5b78\u671f\u53ea\u5269\u4e00\u500b\u55ae\u5143\u3002\u5168\u5e74\u8a08\u756b\u5305\u62ec\u4e0b\u5b78\u671f\u3002';\n\n    return {\n      ready: true,\n      start: start,\n      left: left,\n      welcome: welcome,\n      invite: invite,\n      bestId: bestId(plans),\n      hint: hint,\n      plans: plans\n    };\n  }\n\n  return {\n    UNIT: UNIT,\n    SEMESTER: SEMESTER,\n    YEAR: YEAR,\n    CODE: CODE,\n    WELCOME: WELCOME,\n    INVITE: INVITE,\n    format: format,\n    describe: describe\n  };\n});\n";
const quoteSource = "/* The price for a practice plan. The browser can show it. The server charges it. */\n(function (root, factory) {\n  var api = factory(function () {\n    if (root && root.PayPlans && root.PayPlans.describe) return root.PayPlans;\n    if (typeof module === 'object' && module && typeof module.require === 'function') {\n      return module.require('./pay-plans.js');\n    }\n    return null;\n  });\n  if (typeof module === 'object' && module && module.exports) module.exports = api;\n  if (root) root.PracticeQuote = api;\n})(typeof globalThis !== 'undefined' ? globalThis : this, function (loadPlans) {\n  function fail(message, status) {\n    var error = new Error(message);\n    error.status = status;\n    return error;\n  }\n\n  function quote(input) {\n    var plans = loadPlans();\n    if (!plans || !plans.describe) throw fail('Prices are missing.', 500);\n    var body = input || {};\n    if (body.book !== 'oxford' || body.series !== 'oxford' || body.level !== 'p6') {\n      throw fail('\u9019\u672c\u66f8\u672a\u6709\u6536\u8cbb\u9810\u89bd\u3002', 400);\n    }\n    var term = body.term === 'second' ? 'second' : 'first';\n    var quoteResult = plans.describe({\n      unitsInTerm: 6,\n      hasTwoBooks: true,\n      term: term,\n      start: body.start,\n      welcomeCode: body.welcomeCode,\n      inviteCode: body.inviteCode\n    });\n    if (!quoteResult.ready) throw fail('\u9019\u672c\u66f8\u672a\u6709\u6536\u8cbb\u9810\u89bd\u3002', 400);\n    var plan = null;\n    (quoteResult.plans || []).forEach(function (item) {\n      if (item.id === body.plan) plan = item;\n    });\n    if (!plan) throw fail('\u8acb\u518d\u63c0\u4e00\u500b\u8a08\u756b\u3002', 400);\n    var amount = Math.round(Number(plan.pay) * 100) / 100;\n    if (!isFinite(amount) || amount <= 0) throw fail('\u9019\u500b\u8a08\u756b\u672a\u6709\u50f9\u9322\u3002', 400);\n    return {\n      amount: amount,\n      title: plan.title,\n      plan: plan.id,\n      term: term,\n      start: quoteResult.start,\n      currency: 'HKD'\n    };\n  }\n\n  return { quote: quote };\n});\n";

function loadQuote() {
  const run = new Function("module", "exports", plansSource + "\n" + quoteSource);
  const holder: { exports: { quote?: (input: Record<string, unknown>) => Quote } } = { exports: {} };
  run(holder, holder.exports);
  if (!holder.exports.quote) throw new Error("Prices are missing.");
  return holder.exports.quote;
}

type Quote = {
  amount: number;
  title: string;
  plan: string;
  term: string;
  start: number;
  currency: string;
};

const quotePractice = loadQuote();

async function editor(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = publishableKey();
  if (!match || !url || !key) return false;
  const response = await fetch(url + "/rest/v1/rpc/is_content_editor", {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + match[1],
      "content-type": "application/json",
    },
    body: "{}",
  });
  if (!response.ok) return false;
  return await response.json() === true;
}

async function airwallexToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const id = Deno.env.get("AIRWALLEX_CLIENT_ID") || "";
  const apiKey = Deno.env.get("AIRWALLEX_API_KEY") || "";
  if (!id || !apiKey) {
    const error = new Error("Airwallex 測試環境還沒有接上。練習沒有上鎖。");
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
    const error = new Error("測試付款未能打開。請稍後再試。");
    (error as Error & { status?: number }).status = 502;
    throw error;
  }
  token = body.token;
  tokenExp = Date.parse(body.expires_at) || (Date.now() + 20 * 60 * 1000);
  return token;
}

async function createIntent(quoted: Quote) {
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
        mode: "test",
        plan: quoted.plan,
        term: quoted.term,
        start: String(quoted.start),
      },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id || !body.client_secret) {
    console.error("airwallex intent failed", response.status);
    const error = new Error("測試付款未能打開。請稍後再試。");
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
    env: "demo",
  };
}

async function intentStatus(id: string) {
  if (!/^int_[A-Za-z0-9]+$/.test(id)) return json(400, { error: "這個測試付款沒有編號。練習尚未解鎖。" });
  const access = await airwallexToken();
  const response = await fetch(API + "/api/v1/pa/payment_intents/" + id, {
    headers: { Authorization: "Bearer " + access },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.metadata || body.metadata.kind !== "practice") {
    return json(404, { error: "找不到這次練習測試付款。練習尚未解鎖。" });
  }
  const paid = body.status === "SUCCEEDED";
  const planTitles: Record<string, string> = {
    unit: "這一個單元",
    semester: "用到學期尾",
    year: "用到學年尾",
  };
  const amount = Math.round(Number(body.amount) * 100) / 100;
  const plan = String(body.metadata.plan || "");
  const planName = planTitles[plan] || "";
  const term = body.metadata.term === "second" ? "second" : "first";
  const termName = term === "second" ? "Book B（下學期）" : "Book A（上學期）";
  const start = String(body.metadata.start || "");
  return json(200, {
    id: body.id,
    status: body.status || "",
    paid: false,
    message: paid
      ? "測試付款已收到。練習尚未解鎖。"
      : "測試付款未完成。練習尚未解鎖。",
    invoice: paid ? {
      number: body.id,
      amount: Number.isFinite(amount) ? "HK$" + amount.toFixed(2) : "",
      item: planName ? "練習 · " + planName : "練習",
      plan: plan,
      term: term,
      start: start,
      scope: start ? termName + "，由單元 " + start + " 開始" : termName,
      paidAt: body.updated_at || body.created_at || "",
      note: "這是測試付款，未收真錢。練習尚未解鎖。",
    } : null,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "這個動作不可用。" });
  try {
    if (!await editor(req)) return json(403, { error: "這個帳號看不到這頁。" });
    const raw = await req.text();
    if (raw.length > 4000) return json(400, { error: "這次付款未能讀取。" });
    const input = JSON.parse(raw || "{}");
    if (input && input.id && !input.plan) return await intentStatus(String(input.id));
    return json(200, await createIntent(quotePractice(input)));
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "測試付款未能打開。請稍後再試。";
    return json(status, { error: message });
  }
});
