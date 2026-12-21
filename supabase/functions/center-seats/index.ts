import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

function cleanName(value: unknown) {
  return String(value || "").trim().slice(0, 40);
}

function cleanUsername(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

function cleanPassword(value: unknown) {
  return String(value || "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "This page only accepts a form post." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  if (!url || !serviceKey) return json(500, { error: "The seat list is not available yet." });

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return json(401, { error: "Sign in first." });
  }

  let payload: {
    action?: string;
    center_slug?: string;
    seat_no?: number;
    student_name?: string;
    username?: string;
    password?: string;
  };
  try {
    const raw = await req.text();
    if (raw.length > 4000) return json(400, { error: "That request could not be read." });
    payload = JSON.parse(raw);
  } catch (_error) {
    return json(400, { error: "That request could not be read." });
  }

  const action = String(payload.action || "");
  if (action !== "save" && action !== "reset") {
    return json(400, { error: "That action is not available." });
  }

  const userClient = createClient(url, anonKey || serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData && userData.user;
  if (userError || !user) return json(401, { error: "Sign in first." });

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: editor } = await userClient.rpc("is_content_editor");
  const isEditor = editor === true;

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return json(403, { error: "This account cannot open the seat list." });

  let centers: { slug: string; seat_count: number }[] = [];
  if (isEditor) {
    const wanted = String(payload.center_slug || "").trim();
    let query = admin.from("tutoring_centers").select("slug, seat_count").order("slug");
    if (wanted) query = query.eq("slug", wanted);
    const { data, error } = await query;
    if (error) return json(500, { error: "Could not open the seat list." });
    centers = data || [];
  } else {
    const { data: center, error: centerError } = await admin
      .from("tutoring_centers")
      .select("slug, seat_count")
      .eq("admin_username", profile.username)
      .maybeSingle();
    if (centerError || !center) return json(403, { error: "This account cannot open the seat list." });
    centers = [center];
  }
  if (!centers.length) return json(403, { error: "This account cannot open the seat list." });

  const seatNo = Number(payload.seat_no);
  const center = centers.length === 1
    ? centers[0]
    : centers.find((row) => row.slug === String(payload.center_slug || "").trim());
  if (!center) return json(400, { error: "Choose a tutoring center." });
  if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > Number(center.seat_count || 0)) {
    return json(400, { error: "Choose one of the seats." });
  }

  const { data: seat, error: seatError } = await admin
    .from("tutoring_seats")
    .select("seat_no, student_name, username, password, user_id")
    .eq("center_slug", center.slug)
    .eq("seat_no", seatNo)
    .maybeSingle();
  if (seatError || !seat) return json(404, { error: "That seat is not on this list." });

  async function dropSeatLogin(userId: string | null) {
    if (!userId) return;
    const { data: loginProfile } = await admin
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    const loginName = String((loginProfile && loginProfile.username) || "");
    if (loginName === "abc_tutoring" || loginName === "abc-tutoring" || loginName === "abc_student") {
      return;
    }
    await admin.auth.admin.deleteUser(userId);
  }

  if (action === "reset") {
    await dropSeatLogin(seat.user_id);
    const { error: saveError } = await admin
      .from("tutoring_seats")
      .update({
        student_name: "",
        username: "",
        password: "",
        user_id: null,
        password_set: false,
        updated_at: new Date().toISOString(),
      })
      .eq("center_slug", center.slug)
      .eq("seat_no", seatNo);
    if (saveError) return json(500, { error: "The seat list could not be updated." });
    return json(200, { ok: true, seat_no: seatNo, student_name: "", username: "", password: "" });
  }

  const studentName = payload.student_name === undefined ? String(seat.student_name || "") : cleanName(payload.student_name);
  const username = payload.username === undefined ? cleanUsername(seat.username) : cleanUsername(payload.username);
  const password = payload.password === undefined ? cleanPassword(seat.password) : cleanPassword(payload.password);

  if (username && !USERNAME.test(username)) {
    return json(400, { error: "Use a username with 3–20 letters, numbers, or underscores. Start with a letter." });
  }
  if (username === "abc_tutoring" || username === "abc-tutoring" || username === "abc_student") {
    return json(409, { error: "That username is taken." });
  }
  if (password && password.length > 72) {
    return json(400, { error: "Use a password with 72 characters or fewer." });
  }
  if (username) {
    const { data: seatHit } = await admin
      .from("tutoring_seats")
      .select("center_slug, seat_no")
      .eq("username", username)
      .maybeSingle();
    if (seatHit && (seatHit.center_slug !== center.slug || Number(seatHit.seat_no) !== seatNo)) {
      return json(409, { error: "That username is taken." });
    }
  }

  await dropSeatLogin(seat.user_id);

  const { error: saveError } = await admin
    .from("tutoring_seats")
    .update({
      student_name: studentName,
      username,
      password,
      user_id: null,
      password_set: false,
      updated_at: new Date().toISOString(),
    })
    .eq("center_slug", center.slug)
    .eq("seat_no", seatNo);
  if (saveError) return json(500, { error: "The seat list could not be updated." });

  return json(200, {
    ok: true,
    center_slug: center.slug,
    seat_no: seatNo,
    student_name: studentName,
    username,
    password,
  });
});
