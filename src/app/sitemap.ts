import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const supabase = await createClient();
  const [{ data: books }, { data: events }] = await Promise.all([
    supabase.from("books").select("id").limit(5000),
    supabase.from("events").select("slug"),
  ]);

  return [
    ...["", "/katalog", "/agenda", "/reservasi", "/kunjungi", "/syarat"].map((p) => ({ url: `${site}${p}` })),
    ...(books ?? []).map((b) => ({ url: `${site}/katalog/${b.id}` })),
    ...(events ?? []).map((e) => ({ url: `${site}/agenda/${e.slug}` })),
  ];
}
