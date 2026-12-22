import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const MAX_LOGO_BYTES = 400_000;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

function cleanName(value: unknown) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 80);
}

function decodeLogo(value: unknown) {
  const raw = String(value || "");
  const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const binary = atob(match[2].replace(/\s+/g, ""));
  if (!binary.length || binary.length > MAX_LOGO_BYTES) return null;
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const type = match[1];
  if (type === "image/png" && !(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)) {
    return null;
  }
  if (type === "image/jpeg" && !(bytes[0] === 0xff && bytes[1] === 0xd8)) return null;
  if (type === "image/webp" && !(bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46)) {
    return null;
  }
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  return { bytes, type, ext };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "This page only accepts a form post." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  if (!url || !serviceKey) return json(500, { error: "Center details are not available yet." });

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return json(401, { error: "Sign in first." });
  }

  let payload: {
    action?: string;
    center_slug?: string;
    display_name?: string;
    logo_data?: string;
    clear_logo?: boolean;
  };
  try {
    const raw = await req.text();
    if (raw.length > 700000) return json(400, { error: "That logo is too large." });
    payload = JSON.parse(raw);
  } catch (_error) {
    return json(400, { error: "That request could not be read." });
  }

  const action = String(payload.action || "");
  if (action !== "save") return json(400, { error: "That action is not available." });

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
  if (profileError || !profile) return json(403, { error: "This account cannot change the center details." });
  const demoLogin = String(profile.username || "").toLowerCase();
  if (!isEditor && (demoLogin === "abc_tutoring" || demoLogin === "abc-tutoring")) {
    return json(403, { error: "This demo does not save center changes." });
  }

  const wanted = String(payload.center_slug || "").trim().toLowerCase();
  let center: { slug: string; display_name: string; logo_url: string } | null = null;
  if (isEditor && wanted) {
    const { data, error } = await admin
      .from("tutoring_centers")
      .select("slug, display_name, logo_url")
      .eq("slug", wanted)
      .maybeSingle();
    if (error) return json(500, { error: "Could not open the center details." });
    center = data;
  } else {
    const { data, error } = await admin
      .from("tutoring_centers")
      .select("slug, display_name, logo_url")
      .eq("admin_username", profile.username)
      .maybeSingle();
    if (error) return json(500, { error: "Could not open the center details." });
    center = data;
  }
  if (!center) return json(403, { error: "This account cannot change the center details." });

  const displayName = cleanName(payload.display_name);
  if (!displayName) return json(400, { error: "Enter the center name." });

  let logoUrl = String(center.logo_url || "");
  if (payload.clear_logo === true) {
    logoUrl = "";
  } else if (payload.logo_data) {
    const logo = decodeLogo(payload.logo_data);
    if (!logo) return json(400, { error: "Use a PNG, JPEG, or WebP logo under 400 KB." });
    const path = center.slug + "/logo." + logo.ext;
    const uploaded = await admin.storage.from("center-brand").upload(path, logo.bytes, {
      contentType: logo.type,
      upsert: true,
    });
    if (uploaded.error) return json(500, { error: "The logo could not be saved." });
    const pub = admin.storage.from("center-brand").getPublicUrl(path);
    logoUrl = String((pub && pub.data && pub.data.publicUrl) || "");
    if (!logoUrl) return json(500, { error: "The logo could not be saved." });
    logoUrl += (logoUrl.indexOf("?") === -1 ? "?" : "&") + "v=" + Date.now();
  }

  const { error: saveError } = await admin
    .from("tutoring_centers")
    .update({ display_name: displayName, logo_url: logoUrl })
    .eq("slug", center.slug);
  if (saveError) return json(500, { error: "The center details could not be saved." });

  return json(200, {
    ok: true,
    slug: center.slug,
    display_name: displayName,
    logo_url: logoUrl,
  });
});
