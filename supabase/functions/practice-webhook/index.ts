import "jsr:@supabase/functions-js/edge-runtime.d.ts";

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((part) => part.toString(16).padStart(2, "0")).join("");
}

function fresh(timestamp: string) {
  const n = Number(timestamp);
  if (!Number.isFinite(n)) return false;
  const ms = n > 1e12 ? n : n * 1000;
  return Math.abs(Date.now() - ms) < 5 * 60 * 1000;
}

async function signatureOk(secret: string, timestamp: string, raw: string, signature: string) {
  if (!secret || !timestamp || !signature || !fresh(timestamp)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(timestamp + raw));
  const expected = hex(signed);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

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

async function settle(intent: { id?: string; amount?: unknown; currency?: unknown; metadata?: Record<string, string> }) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const meta = intent.metadata || {};
  const payer = String(meta.payer || "");
  if (!url || !service || !intent.id || !/^[0-9a-f-]{36}$/i.test(payer)) return false;
  if (meta.kind !== "practice") return false;
  const response = await fetch(url + "/rest/v1/rpc/practice_settle", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      payment_id: intent.id,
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
      amount_charged: moneyOrNull(intent.amount),
      currency: currencyOrNull(intent.currency),
      plan_name: planNameOrNull(meta.plan_name),
      list_price: moneyOrNull(meta.list_price),
      coupon_amount: moneyOrNull(meta.coupon_amount),
    }),
  }).catch(() => null);
  if (!response || !response.ok) return false;
  const granted = await response.json().catch(() => false);
  return granted === true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok", { status: 200 });
  const secret = Deno.env.get("AIRWALLEX_WEBHOOK_SECRET") || "";
  if (!secret) return new Response("missing secret", { status: 503 });
  const raw = await req.text();
  if (raw.length > 200000) return new Response("too large", { status: 400 });
  const ok = await signatureOk(
    secret,
    req.headers.get("x-timestamp") || "",
    raw,
    req.headers.get("x-signature") || "",
  );
  if (!ok) return new Response("bad signature", { status: 400 });
  let event: { name?: string; data?: { object?: Record<string, unknown> } & Record<string, unknown> };
  try {
    event = JSON.parse(raw);
  } catch (_error) {
    return new Response("bad json", { status: 400 });
  }
  if (event.name !== "payment_intent.succeeded") return new Response("ok", { status: 200 });
  const data = event.data || {};
  const intent = (data.object || data) as {
    id?: string;
    status?: string;
    amount?: unknown;
    currency?: unknown;
    metadata?: Record<string, string>;
  };
  if (intent.status && intent.status !== "SUCCEEDED") return new Response("ok", { status: 200 });
  await settle(intent);
  return new Response("ok", { status: 200 });
});
