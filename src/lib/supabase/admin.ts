import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Klien service role: melewati RLS. Hanya untuk kode server yang sudah memeriksa
 * hak aksesnya sendiri (kios, unggah KTP, tugas cron, aksi admin).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local");

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
