import { createClient } from "@supabase/supabase-js";
import { withTimeout } from "./net";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key && !url.includes("YOUR_PROJECT_REF") && !key.includes("YOUR_SUPABASE"));
export const supabase = supabaseConfigured && url && key
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      // Catalogue reads give up after 15 s on a stalled connection instead of spinning forever.
      global: { fetch: withTimeout((...args) => fetch(...args)) },
    })
  : null;