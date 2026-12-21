import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
const DOMAIN = "learners.localhost";
const DEFAULT_PASSWORD = "abc-student";
const LETTERS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;
const PROTECTED = new Set(["abc_tutoring", "abc-tutoring", "abc_student"]);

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
  if (action !== "save" && action !== "reset" && action !== "reset_password" && action !== "prepare") {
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

  async function dropSeatLogin(userId: string | null) {
    if (!userId) return;
    const { data: loginProfile } = await admin
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    const loginName = String((loginProfile && loginProfile.username) || "");
    if (PROTECTED.has(loginName)) return;
    await admin.auth.admin.deleteUser(userId);
  }

  async function findProfileId(username: string) {
    const { data } = await admin
      .from("profiles")
      .select("id, username")
      .eq("username", username)
      .maybeSingle();
    return data && data.id ? String(data.id) : "";
  }

  async function ensureLogin(username: string, password: string, currentId: string | null) {
    if (PROTECTED.has(username)) {
      throw new Error("That username is taken.");
    }
    let userId = currentId || "";
    if (userId) {
      const { data: loginProfile } = await admin
        .from("profiles")
        .select("username")
        .eq("id", userId)
        .maybeSingle();
      const currentName = String((loginProfile && loginProfile.username) || "");
      if (PROTECTED.has(currentName)) userId = "";
    }
    if (!userId) {
      const existingId = await findProfileId(username);
      if (existingId) {
        const { data: takenSeat } = await admin
          .from("tutoring_seats")
          .select("center_slug, seat_no")
          .eq("user_id", existingId)
          .maybeSingle();
        if (takenSeat) throw new Error("That username is taken.");
        userId = existingId;
      }
    }
    if (!userId) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: `${username}@${DOMAIN}`,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (createError || !created || !created.user) {
        const message = (createError && createError.message) || "";
        if (/already|registered|taken|duplicate/i.test(message)) {
          const existingId = await findProfileId(username);
          if (!existingId) throw new Error("Could not save that seat.");
          userId = existingId;
        } else {
          throw new Error("Could not save that seat.");
        }
      } else {
        userId = created.user.id;
      }
    }
    const { data: loginProfile } = await admin
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    const currentName = String((loginProfile && loginProfile.username) || "");
    if (currentName && currentName !== username) {
      const { error: renameError } = await admin.rpc("admin_rename_seat_user", {
        p_user_id: userId,
        p_username: username,
      });
      if (renameError) throw new Error("That username is taken.");
    }
    if (password) {
      const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
      if (updateError) throw new Error("Could not save that seat.");
    }
    return userId;
  }

  if (action === "prepare") {
    for (const center of centers) {
      const { data: seats, error: seatError } = await admin
        .from("tutoring_seats")
        .select("seat_no, username, password, password_visible, user_id")
        .eq("center_slug", center.slug)
        .order("seat_no");
      if (seatError) return json(500, { error: "Could not open the seat list." });
      for (const seat of seats || []) {
        const username = cleanUsername(seat.username);
        let password = cleanPassword(seat.password);
        const visible = seat.password_visible !== false;
        if (!username) continue;
        if (visible && !password) password = DEFAULT_PASSWORD;
        if (!visible) {
          if (!seat.user_id) continue;
          continue;
        }
        if (password.length < 6 || password.length > 72) continue;
        try {
          const userId = await ensureLogin(username, seat.user_id ? "" : password, seat.user_id);
          const { error: saveError } = await admin
            .from("tutoring_seats")
            .update({
              password,
              password_visible: true,
              password_set: true,
              user_id: userId,
              updated_at: new Date().toISOString(),
            })
            .eq("center_slug", center.slug)
            .eq("seat_no", seat.seat_no);
          if (saveError) return json(500, { error: "The seat list could not be updated." });
        } catch (error) {
          console.error("prepare seat failed", error);
        }
      }
    }
    return json(200, { ok: true });
  }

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
    .select("seat_no, student_name, username, password, password_visible, user_id")
    .eq("center_slug", center.slug)
    .eq("seat_no", seatNo)
    .maybeSingle();
  if (seatError || !seat) return json(404, { error: "That seat is not on this list." });

  if (action === "reset" || action === "reset_password") {
    const username = cleanUsername(seat.username);
    if (!username) return json(400, { error: "Save a username before resetting the password." });
    if (!USERNAME.test(username) || PROTECTED.has(username)) {
      return json(400, { error: "Save a valid username before resetting the password." });
    }
    const password = randomPassword();
    try {
      const userId = await ensureLogin(username, password, seat.user_id);
      const { error: saveError } = await admin
        .from("tutoring_seats")
        .update({
          password,
          password_visible: true,
          password_set: true,
          user_id: userId,
          updated_at: new Date().toISOString(),
        })
        .eq("center_slug", center.slug)
        .eq("seat_no", seatNo);
      if (saveError) return json(500, { error: "The seat list could not be updated." });
      return json(200, {
        ok: true,
        center_slug: center.slug,
        seat_no: seatNo,
        student_name: seat.student_name,
        username,
        password,
        password_visible: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not make that password.";
      return json(500, { error: message });
    }
  }

  const studentName = payload.student_name === undefined ? String(seat.student_name || "") : cleanName(payload.student_name);
  const username = payload.username === undefined ? cleanUsername(seat.username) : cleanUsername(payload.username);
  const typedPassword = payload.password === undefined ? "" : cleanPassword(payload.password);
  const visible = seat.password_visible !== false;
  let password = visible ? cleanPassword(seat.password) : "";
  let passwordVisible = visible;
  let passwordSet = !!seat.user_id || !!password;

  if (username && !USERNAME.test(username)) {
    return json(400, { error: "Use a username with 3–20 letters, numbers, or underscores. Start with a letter." });
  }
  if (PROTECTED.has(username)) {
    return json(409, { error: "That username is taken." });
  }
  if (typedPassword && typedPassword.length > 72) {
    return json(400, { error: "Use a password with 72 characters or fewer." });
  }
  if (typedPassword && typedPassword.length < 6) {
    return json(400, { error: "Use a password with 6 to 72 characters." });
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

  if (!username) {
    await dropSeatLogin(seat.user_id);
    const { error: saveError } = await admin
      .from("tutoring_seats")
      .update({
        student_name: studentName,
        username: "",
        password: "",
        password_visible: true,
        password_set: false,
        user_id: null,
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
      username: "",
      password: "",
      password_visible: true,
    });
  }

  if (typedPassword) {
    password = typedPassword;
    passwordVisible = true;
    passwordSet = true;
  } else if (visible && !password) {
    password = DEFAULT_PASSWORD;
    passwordVisible = true;
    passwordSet = true;
  }

  try {
    let userId = seat.user_id as string | null;
    if (passwordVisible && password) {
      userId = await ensureLogin(username, password, userId);
    } else if (userId) {
      userId = await ensureLogin(username, "", userId);
    } else if (password) {
      userId = await ensureLogin(username, password, null);
      passwordVisible = true;
      passwordSet = true;
    }
    const { error: saveError } = await admin
      .from("tutoring_seats")
      .update({
        student_name: studentName,
        username,
        password: passwordVisible ? password : "",
        password_visible: passwordVisible,
        password_set: passwordSet,
        user_id: userId,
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
      password: passwordVisible ? password : "",
      password_visible: passwordVisible,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that seat.";
    return json(409, { error: message });
  }
});
