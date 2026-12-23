"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { back } from "@/lib/flash";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { uploadCover } from "@/lib/images";
import { parseCsv } from "@/lib/csv";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

async function log(userId: string, aksi: string, subjek: string, detail?: object) {
  await createAdminClient().from("activity_log").insert({ user_id: userId, aksi, subjek, detail });
}

/** Kode eksemplar berikutnya untuk kategori, mis. GD-007. */
async function nextCodes(prefix: string, count: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("book_copies").select("kode").like("kode", `${prefix}-%`);
  const max = Math.max(0, ...(data ?? []).map((c) => Number(c.kode.split("-")[1]) || 0));
  return Array.from({ length: count }, (_, i) => `${prefix}-${String(max + i + 1).padStart(3, "0")}`);
}

// ===== Buku (Admin & Kurator) =====
export async function saveBook(formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();
  const id = str(formData, "id");

  const row = {
    category_id: Number(str(formData, "category_id")),
    judul: str(formData, "judul"),
    penulis: str(formData, "penulis"),
    penerbit: str(formData, "penerbit") || null,
    tahun: num(formData, "tahun"),
    halaman: num(formData, "halaman"),
    bahasa: str(formData, "bahasa") || "Indonesia",
    isbn: str(formData, "isbn") || null,
    sinopsis: str(formData, "sinopsis") || null,
    catatan_kurator: str(formData, "catatan_kurator") || null,
    mode: str(formData, "mode") === "baca_di_tempat" ? "baca_di_tempat" : "pinjam",
  };
  const here = id ? `/admin/buku/${id}` : "/admin/buku/baru";
  if (!row.judul || !row.penulis || !row.category_id) back(here, { err: "Kategori, judul, dan penulis wajib diisi." });

  let bookId = Number(id);
  if (id) {
    const { error } = await supabase.from("books").update(row).eq("id", bookId);
    if (error) back(here, { err: error.message });
  } else {
    const { data, error } = await supabase.from("books").insert(row).select("id").single();
    if (error) back(here, { err: error.message });
    bookId = data!.id;

    const { data: cat } = await supabase.from("categories").select("kode").eq("id", row.category_id).single();
    const count = Math.min(20, Math.max(1, Number(str(formData, "jumlah")) || 1));
    const codes = await nextCodes(cat!.kode, count);
    await supabase.from("book_copies").insert(codes.map((kode) => ({ book_id: bookId, kode, lokasi_rak: str(formData, "lokasi_rak") || null })));
  }

  await log(me.id, id ? "ubah_buku" : "tambah_buku", `book:${bookId}`, { judul: row.judul });
  revalidatePath("/katalog");
  back(`/admin/buku/${bookId}`, { ok: "Buku disimpan." });
}

export async function deleteBook(formData: FormData) {
  const me = await requireStaff();
  const id = Number(formData.get("id"));
  const { error } = await (await createClient()).from("books").delete().eq("id", id);
  if (error) back(`/admin/buku/${id}`, { err: "Buku punya riwayat pinjaman/booking dan tidak bisa dihapus. Tandai eksemplarnya hilang." });
  await log(me.id, "hapus_buku", `book:${id}`);
  revalidatePath("/katalog");
  back("/admin/buku", { ok: "Buku dihapus." });
}

export async function addCopy(formData: FormData) {
  await requireStaff();
  const bookId = Number(formData.get("book_id"));
  const supabase = await createClient();
  const { data: b } = await supabase.from("books").select("categories(kode)").eq("id", bookId).single<{ categories: { kode: string } }>();
  const [kode] = await nextCodes(b!.categories.kode, 1);
  await supabase.from("book_copies").insert({ book_id: bookId, kode, lokasi_rak: str(formData, "lokasi_rak") || null });
  back(`/admin/buku/${bookId}`, { ok: `Eksemplar ${kode} ditambahkan.` });
}

export async function setCopyStatus(formData: FormData) {
  await requireStaff();
  const bookId = Number(formData.get("book_id"));
  const status = str(formData, "status") === "lost" ? "lost" : "available";
  const { error } = await (await createClient()).from("book_copies").update({ status }).eq("id", Number(formData.get("id"))).in("status", ["available", "lost"]);
  back(`/admin/buku/${bookId}`, error ? { err: error.message } : { ok: "Status eksemplar diubah." });
}

export async function addImage(formData: FormData) {
  await requireStaff();
  const bookId = Number(formData.get("book_id"));
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) back(`/admin/buku/${bookId}`, { err: "Pilih gambar." });
  if (!(file as File).type.startsWith("image/")) back(`/admin/buku/${bookId}`, { err: "File harus gambar." });

  const supabase = await createClient();
  const { count } = await supabase.from("book_images").select("id", { count: "exact", head: true }).eq("book_id", bookId);
  if ((count ?? 0) >= 3) back(`/admin/buku/${bookId}`, { err: "Maksimal 3 gambar (sampul, daftar isi, contoh)." });

  const path = await uploadCover(file as File);
  const jenis = ["sampul", "daftar isi", "contoh"].includes(str(formData, "jenis")) ? str(formData, "jenis") : "sampul";
  await supabase.from("book_images").insert({ book_id: bookId, path, jenis, urutan: count ?? 0 });
  revalidatePath("/katalog");
  back(`/admin/buku/${bookId}`, { ok: "Gambar ditambahkan." });
}

export async function deleteImage(formData: FormData) {
  await requireStaff();
  const bookId = Number(formData.get("book_id"));
  const supabase = await createClient();
  const { data } = await supabase.from("book_images").select("path").eq("id", Number(formData.get("id"))).maybeSingle();
  if (data) {
    await supabase.from("book_images").delete().eq("id", Number(formData.get("id")));
    await createAdminClient().storage.from("covers").remove([data.path]);
  }
  back(`/admin/buku/${bookId}`, { ok: "Gambar dihapus." });
}

/** Impor massal CSV (F9.1). Kolom: kode_kategori,judul,penulis,penerbit,tahun,halaman,bahasa,isbn,sinopsis,catatan_kurator,mode,lokasi_rak,jumlah_eksemplar */
export async function importBooks(formData: FormData) {
  const me = await requireStaff();
  const file = formData.get("csv");
  if (!(file instanceof File) || !file.size) back("/admin/buku", { err: "Pilih file CSV." });

  const rows = parseCsv(await (file as File).text());
  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, kode");
  const catId = new Map((cats ?? []).map((c) => [c.kode, c.id]));

  let ok = 0;
  const skipped: string[] = [];
  for (const [i, r] of rows.entries()) {
    const kode = (r.kode_kategori ?? "").toUpperCase();
    if (!catId.has(kode) || !r.judul) { skipped.push(`baris ${i + 2}`); continue; }
    const { data: book, error } = await supabase.from("books").insert({
      category_id: catId.get(kode), judul: r.judul, penulis: r.penulis || "-", penerbit: r.penerbit || null,
      tahun: r.tahun ? Number(r.tahun) : null, halaman: r.halaman ? Number(r.halaman) : null,
      bahasa: r.bahasa || "Indonesia", isbn: r.isbn || null, sinopsis: r.sinopsis || null,
      catatan_kurator: r.catatan_kurator || null, mode: r.mode === "baca_di_tempat" ? "baca_di_tempat" : "pinjam",
    }).select("id").single();
    if (error) { skipped.push(`baris ${i + 2}`); continue; }
    const codes = await nextCodes(kode, Math.min(20, Math.max(1, Number(r.jumlah_eksemplar) || 1)));
    await supabase.from("book_copies").insert(codes.map((c) => ({ book_id: book.id, kode: c, lokasi_rak: r.lokasi_rak || null })));
    ok++;
  }
  await log(me.id, "impor_buku", "books", { ok, dilewati: skipped.length });
  revalidatePath("/katalog");
  back("/admin/buku", { ok: `${ok} judul diimpor.${skipped.length ? ` Dilewati: ${skipped.slice(0, 10).join(", ")}.` : ""}` });
}

// ===== Acara (Admin & Kurator) =====
export async function saveEvent(formData: FormData) {
  const me = await requireStaff();
  const supabase = await createClient();
  const id = str(formData, "id");
  const slug = str(formData, "slug").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const row = {
    judul: str(formData, "judul"), slug, jenis: str(formData, "jenis") || "diskusi",
    penyelenggara: str(formData, "penyelenggara") || null,
    mulai: new Date(`${str(formData, "mulai")}:00+07:00`).toISOString(),
    selesai: str(formData, "selesai") ? new Date(`${str(formData, "selesai")}:00+07:00`).toISOString() : null,
    kuota: Number(str(formData, "kuota")) || 0, biaya: Number(str(formData, "biaya")) || 0,
    deskripsi: str(formData, "deskripsi") || null, perlu_dibawa: str(formData, "perlu_dibawa") || null,
  };
  const here = id ? `/admin/acara/${id}` : "/admin/acara/baru";
  if (!row.judul || !row.slug || !str(formData, "mulai")) back(here, { err: "Judul, slug, dan waktu mulai wajib diisi." });

  const q = id ? supabase.from("events").update(row).eq("id", Number(id)).select("id").single() : supabase.from("events").insert(row).select("id").single();
  const { data, error } = await q;
  if (error) back(here, { err: error.code === "23505" ? "Slug sudah dipakai acara lain." : error.message });

  await log(me.id, id ? "ubah_acara" : "tambah_acara", `event:${data!.id}`, { judul: row.judul });
  revalidatePath("/agenda");
  back(`/admin/acara/${data!.id}`, { ok: "Acara disimpan." });
}

export async function deleteEvent(formData: FormData) {
  const me = await requireStaff();
  const id = Number(formData.get("id"));
  await (await createClient()).from("events").delete().eq("id", id);
  await log(me.id, "hapus_acara", `event:${id}`);
  revalidatePath("/agenda");
  back("/admin/acara", { ok: "Acara dihapus." });
}

// ===== Anggota, pinjaman, pengaturan (Admin) =====
export async function setMemberStatus(formData: FormData) {
  await requireAdmin();
  const status = str(formData, "status");
  const reason = str(formData, "alasan") || null;
  if (status === "pending" && !reason) back("/admin/anggota", { err: "Tulis alasan penolakan." });

  const { error } = await (await createClient()).rpc("admin_set_member_status", { p_user: str(formData, "user_id"), p_status: status, p_reason: reason });
  back("/admin/anggota", error ? { err: error.message } : { ok: "Status anggota diperbarui." });
}

export async function returnLoan(formData: FormData) {
  const me = await requireAdmin();
  const { data } = await createAdminClient().rpc("kiosk_return", { p_code: str(formData, "kode") });
  await log(me.id, "kembalikan_manual", `copy:${str(formData, "kode")}`);
  back("/admin/pinjaman", data?.ok ? { ok: data.message } : { err: data?.message ?? "Gagal." });
}

export async function addClosedDate(formData: FormData) {
  await requireAdmin();
  const { error } = await (await createClient()).from("closed_dates").insert({ tanggal: str(formData, "tanggal"), alasan: str(formData, "alasan") || null });
  back("/admin/pengaturan", error ? { err: "Tanggal sudah ditutup atau tidak valid." } : { ok: "Tanggal ditutup." });
}

export async function removeClosedDate(formData: FormData) {
  await requireAdmin();
  await (await createClient()).from("closed_dates").delete().eq("tanggal", str(formData, "tanggal"));
  back("/admin/pengaturan", { ok: "Tanggal dibuka kembali." });
}

export async function saveSlot(formData: FormData) {
  await requireAdmin();
  const row = { kapasitas: Number(str(formData, "kapasitas")) || 12, aktif: formData.get("aktif") === "on" };
  await (await createClient()).from("time_slots").update(row).eq("id", Number(formData.get("id")));
  back("/admin/pengaturan", { ok: "Slot disimpan." });
}

export async function saveSetting(formData: FormData) {
  await requireAdmin();
  const value = Number(str(formData, "value"));
  if (!Number.isInteger(value) || value < 1) back("/admin/pengaturan", { err: "Nilai harus bilangan bulat positif." });
  await (await createClient()).from("settings").update({ value }).eq("key", str(formData, "key"));
  back("/admin/pengaturan", { ok: "Pengaturan disimpan." });
}
