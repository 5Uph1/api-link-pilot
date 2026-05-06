import { createClient, SupabaseClient } from "@supabase/supabase-js";

// ✅ Cached — tidak dibuat ulang setiap invocation di container yang sama
let _supabaseAdmin: SupabaseClient | null = null;

export const getSupabaseAdmin = (): SupabaseClient => {
  if (_supabaseAdmin) return _supabaseAdmin;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY tidak ada");
  }

  _supabaseAdmin = createClient(url, key, {
    auth: {
      autoRefreshToken: false, // ✅ tidak perlu di serverless
      persistSession: false, // ✅ tidak ada session di serverless
    },
  });

  return _supabaseAdmin;
};

let _supabaseClient: SupabaseClient | null = null;

export const getSupabaseClient = (): SupabaseClient => {
  if (_supabaseClient) return _supabaseClient;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("SUPABASE_URL atau SUPABASE_ANON_KEY tidak ada");
  }

  _supabaseClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return _supabaseClient;
};

export const supabase = {
  admin: getSupabaseAdmin,
  client: getSupabaseClient,
};
