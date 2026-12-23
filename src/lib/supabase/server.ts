import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Klien Supabase atas nama pengguna yang sedang masuk (cookie sesi). RLS berlaku. */
export async function createClient() {
  const store = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Dipanggil dari Server Component: cookie diperbarui oleh proxy.ts.
          }
        },
      },
    },
  );
}
