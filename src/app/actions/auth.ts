"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { back, safeNext } from "@/lib/flash";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const AUTH_ERRORS: Record<string, string> = {
  "Invalid login credentials": "Email atau kata sandi salah.",
  "Email not confirmed": "Email belum diverifikasi. Cek kotak masukmu untuk tautan verifikasi.",
};

export async function login(formData: FormData) {
  const next = safeNext(str(formData, "next"));
  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({ email: str(formData, "email"), password: str(formData, "password") });
  if (error) back(`/masuk?next=${encodeURIComponent(next)}`, { err: AUTH_ERRORS[error.message] ?? "Gagal masuk. Coba lagi." });

  const { data: p } = await supabase.from("profiles").select("status").single();
  if (p?.status === "frozen") {
    await supabase.auth.signOut();
    back("/masuk", { err: "Akunmu dibekukan. Hubungi staf Ruang Subur." });
  }
  redirect(next);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function register(formData: FormData) {
  const nama = str(formData, "nama");
  const email = str(formData, "email").toLowerCase();
  const hp = str(formData, "hp");
  const password = String(formData.get("password") ?? "");
  const jenis = str(formData, "jenis") === "kartu pelajar" ? "kartu pelajar" : "KTP";
  const dokumen = formData.get("dokumen");

  if (!nama || !hp || !email) back("/daftar", { err: "Nama, email, dan nomor HP wajib diisi." });
  if (password.length < 8) back("/daftar", { err: "Kata sandi minimal 8 karakter." });
  if (password !== String(formData.get("password2") ?? "")) back("/daftar", { err: "Kata sandi dan ulangannya tidak sama." });
  if (formData.get("setuju") !== "on") back("/daftar", { err: "Kamu perlu menyetujui syarat keanggotaan." });
  if (!(dokumen instanceof File) || dokumen.size === 0) back("/daftar", { err: "Unggah foto KTP atau kartu pelajar." });
  const file = dokumen as File;
  if (!["image/jpeg", "image/png"].includes(file.type)) back("/daftar", { err: "Foto harus JPG atau PNG." });
  if (file.size > 2 * 1024 * 1024) back("/daftar", { err: "Foto maksimal 2 MB." });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { nama, hp }, emailRedirectTo: `${site()}/auth/confirm?next=/akun` },
  });
  if (error) back("/daftar", { err: error.message.includes("already") ? "Email ini sudah terdaftar." : "Pendaftaran gagal. Coba lagi." });
  // Supabase menyamarkan email yang sudah ada: user kembali tanpa identities.
  if (!data.user || data.user.identities?.length === 0) back("/daftar", { err: "Email ini sudah terdaftar." });

  // KTP disimpan privat; hanya service role (dan admin lewat tautan bertanda tangan) yang bisa membacanya.
  const admin = createAdminClient();
  const path = `${data.user!.id}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : "jpg"}`;
  const up = await admin.storage.from("member-docs").upload(path, file, { contentType: file.type });
  if (up.error) back("/daftar", { err: "Unggah foto gagal. Coba lagi." });
  await admin.from("member_documents").insert({ user_id: data.user!.id, path, jenis });

  back("/masuk", { ok: "Terdaftar! Cek emailmu untuk verifikasi, lalu datang ke meja agar staf mengaktifkan akunmu." });
}

export async function resendVerification() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) redirect("/masuk");
  await supabase.auth.resend({ type: "signup", email: user.email, options: { emailRedirectTo: `${site()}/auth/confirm?next=/akun` } });
  back("/akun", { ok: "Tautan verifikasi dikirim ulang." });
}

export async function forgotPassword(formData: FormData) {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(str(formData, "email"), { redirectTo: `${site()}/auth/confirm?next=/atur-ulang-sandi` });
  // Pesan sama apa pun hasilnya, agar daftar email anggota tidak bisa ditebak.
  back("/lupa-sandi", { ok: "Jika email terdaftar, tautan atur ulang sudah dikirim." });
}

export async function resetPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) back("/atur-ulang-sandi", { err: "Kata sandi minimal 8 karakter." });
  if (password !== String(formData.get("password2") ?? "")) back("/atur-ulang-sandi", { err: "Kata sandi dan ulangannya tidak sama." });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) back("/atur-ulang-sandi", { err: "Tautan tidak valid atau kedaluwarsa. Minta tautan baru." });
  back("/akun", { ok: "Kata sandi diganti." });
}
