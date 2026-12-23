import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  nama: string;
  email: string;
  hp: string | null;
  member_no: string | null;
  status: "pending" | "active" | "frozen";
  role: "member" | "curator" | "admin";
  pin_hash: string | null;
  rejection_reason: string | null;
};

/** Profil pengguna saat ini, atau null jika belum masuk. Di-cache per request. */
export const getProfile = cache(async (): Promise<(Profile & { emailVerified: boolean }) | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, nama, email, hp, member_no, status, role, pin_hash, rejection_reason")
    .eq("id", user.id)
    .single();

  return data ? { ...(data as Profile), emailVerified: !!user.email_confirmed_at } : null;
});

export async function requireProfile(next?: string) {
  const profile = await getProfile();
  if (!profile) redirect(`/masuk${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return profile;
}

export async function requireStaff() {
  const profile = await requireProfile("/admin");
  if (profile.role !== "admin" && profile.role !== "curator") redirect("/");
  return profile;
}

export async function requireAdmin() {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/admin");
  return profile;
}
