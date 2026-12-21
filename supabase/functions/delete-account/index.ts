// DAWG — in-app account deletion (required by Apple App Store guideline 5.1.1(v) and Google Play).
//
// The signed-in customer calls this with their own access token. The function verifies the
// token, refuses staff accounts and accounts with order history (orders.customer_id is
// ON DELETE RESTRICT so financial records are retained), then deletes the auth user, which
// cascades to profiles, addresses and other user-owned rows.
//
// Deploy:  supabase functions deploy delete-account
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json(401, { error: "Sign in to delete your account." });

  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return json(401, { error: "Your session has expired. Sign in again to delete your account." });

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { count: staffCount, error: staffError } = await admin
    .from("staff_roles").select("user_id", { count: "exact", head: true }).eq("user_id", user.id);
  if (staffError) return json(500, { error: "Could not verify account type. Please try again." });
  if ((staffCount ?? 0) > 0) return json(409, { error: "Store staff accounts must be removed by the store owner." });

  const { count: orderCount, error: orderError } = await admin
    .from("orders").select("id", { count: "exact", head: true }).eq("customer_id", user.id);
  if (orderError) return json(500, { error: "Could not check order history. Please try again." });
  if ((orderCount ?? 0) > 0) {
    return json(409, { error: "Your account has order history the store must keep. Please contact the DAWG store team to close it." });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json(500, { error: "Account deletion failed. Please contact the store team." });

  await admin.from("audit_logs").insert({ action: "account.deleted", entity_type: "auth.user", entity_id: user.id }).then(() => undefined, () => undefined);
  return json(200, { deleted: true });
});
