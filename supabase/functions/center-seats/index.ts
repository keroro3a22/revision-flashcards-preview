import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const DOMAIN = "learners.localhost";
const LETTERS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "This page only accepts a form post." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  if (!url || !serviceKey) return json(500, { error: "Seat passwords are not available yet." });

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return json(401, { error: "Sign in as the center first." });
  }

  let payload: { action?: string; seat_no?: number };
  try {
    const raw = await req.text();
    if (raw.length > 2000) return json(400, { error: "That request could not be read." });
    payload = JSON.parse(raw);
  } catch (_error) {
    return json(400, { error: "That request could not be read." });
  }

  const action = String(payload.action || "");
  const seatNo = Number(payload.seat_no);
  if (action !== "reset" || !Number.isInteger(seatNo) || seatNo < 1 || seatNo > 50) {
    return json(400, { error: "Choose one of the 50 seats." });
  }

  const userClient = createClient(url, anonKey || serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData && userData.user;
  if (userError || !user) return json(401, { error: "Sign in as the center first." });

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return json(403, { error: "This account cannot open the seat list." });

  const { data: center, error: centerError } = await admin
    .from("tutoring_centers")
    .select("slug, seat_count")
    .eq("admin_username", profile.username)
    .maybeSingle();
  if (centerError || !center) return json(403, { error: "This account cannot open the seat list." });
  if (seatNo > Number(center.seat_count || 0)) {
    return json(400, { error: "Choose one of the 50 seats." });
  }

  const { data: seat, error: seatError } = await admin
    .from("tutoring_seats")
    .select("seat_no, username, user_id, password_set")
    .eq("center_slug", center.slug)
    .eq("seat_no", seatNo)
    .maybeSingle();
  if (seatError || !seat) return json(404, { error: "That seat is not on this list." });

  const password = randomPassword();
  let userId = seat.user_id as string | null;

  if (!userId) {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: `${seat.username}@${DOMAIN}`,
      password,
      email_confirm: true,
      user_metadata: { username: seat.username },
    });
    if (createError || !created || !created.user) {
      const message = (createError && createError.message) || "";
      console.error("create seat user failed", message);
      if (/already|registered|taken|duplicate/i.test(message)) {
        const { data: existing } = await admin
          .from("profiles")
          .select("id")
          .eq("username", seat.username)
          .maybeSingle();
        if (!existing) return json(500, { error: "Could not make that password. Try again." });
        userId = existing.id;
        const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
        if (updateError) return json(500, { error: "Could not make that password. Try again." });
      } else {
        return json(500, { error: "Could not make that password. Try again." });
      }
    } else {
      userId = created.user.id;
    }
  } else {
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
    if (updateError) {
      console.error("reset seat password failed", updateError.message);
      return json(500, { error: "Could not make that password. Try again." });
    }
  }

  const { error: saveError } = await admin
    .from("tutoring_seats")
    .update({
      user_id: userId,
      password_set: true,
      updated_at: new Date().toISOString(),
    })
    .eq("center_slug", center.slug)
    .eq("seat_no", seatNo);
  if (saveError) {
    console.error("save seat failed", saveError.message);
    return json(500, { error: "The password was made, but the list could not be updated." });
  }

  return json(200, {
    ok: true,
    seat_no: seatNo,
    username: seat.username,
    password,
  });
});
