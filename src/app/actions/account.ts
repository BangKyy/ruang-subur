"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { back } from "@/lib/flash";
import { sendMail } from "@/lib/mail";
import { tanggalJam } from "@/lib/format";

export async function updateProfile(formData: FormData) {
  await requireProfile("/akun");
  const nama = String(formData.get("nama") ?? "").trim();
  const hp = String(formData.get("hp") ?? "").trim();
  if (!nama || !hp) back("/akun", { err: "Nama dan nomor HP wajib diisi." });

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ nama, hp }).eq("id", (await supabase.auth.getUser()).data.user!.id);
  if (error) back("/akun", { err: "Gagal menyimpan profil." });
  back("/akun", { ok: "Profil disimpan." });
}

export async function setPin(formData: FormData) {
  const me = await requireProfile("/akun");
  const pin = String(formData.get("pin") ?? "");
  if (pin !== String(formData.get("pin2") ?? "")) back("/akun", { err: "PIN dan ulangannya tidak sama." });

  const supabase = await createClient();
  // Mengganti PIN yang sudah ada wajib konfirmasi kata sandi.
  if (me.pin_hash) {
    const { error } = await supabase.auth.signInWithPassword({ email: me.email, password: String(formData.get("password") ?? "") });
    if (error) back("/akun", { err: "Kata sandi salah." });
  }
  const { error } = await supabase.rpc("set_pin", { p_pin: pin });
  if (error) back("/akun", { err: error.message });
  back("/akun", { ok: "PIN disimpan." });
}

export async function cancelBooking(formData: FormData) {
  await requireProfile("/akun");
  const supabase = await createClient();
  await supabase.rpc("cancel_booking", { p_booking: Number(formData.get("id")) });
  revalidatePath("/akun");
  back("/akun", { ok: "Booking dibatalkan." });
}

export async function bookBook(formData: FormData) {
  const id = Number(formData.get("book_id"));
  const me = await requireProfile(`/katalog/${id}`);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("book_booking", { p_book: id }).single<{ expires_at: string; book_copy_id: number }>();
  if (error) back(`/katalog/${id}`, { err: error.message });

  const { data: copy } = await supabase.from("book_copies").select("kode, books(judul)").eq("id", data!.book_copy_id).single<{ kode: string; books: { judul: string } }>();
  await sendMail({
    to: me.email,
    subject: "Booking buku",
    lines: [
      `Halo ${me.nama}, buku "${copy?.books.judul}" (${copy?.kode}) kami tahan untukmu.`,
      `Ambil sebelum ${tanggalJam(data!.expires_at)} WIB lewat kios di meja.`,
    ],
  });
  back("/akun", { ok: `Booking berhasil. Ambil sebelum ${tanggalJam(data!.expires_at)}.` });
}

export async function toggleWishlist(formData: FormData) {
  const id = Number(formData.get("book_id"));
  const me = await requireProfile(`/katalog/${id}`);
  const supabase = await createClient();

  const { data } = await supabase.from("wishlists").select("book_id").eq("book_id", id).maybeSingle();
  if (data) await supabase.from("wishlists").delete().eq("book_id", id).eq("user_id", me.id);
  else await supabase.from("wishlists").insert({ book_id: id, user_id: me.id });
  back(`/katalog/${id}`, { ok: "Wishlist diperbarui." });
}
