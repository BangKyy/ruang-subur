import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail } from "@/lib/mail";
import { hariIni, jam, tanggalPanjang } from "@/lib/format";

// Dipanggil Vercel Cron setiap hari (vercel.json). Hobby hanya mengizinkan jadwal harian,
// jadi booking kedaluwarsa dijaga pg_cron (tiap 5 menit) dan dicek ulang di sini.
export const dynamic = "force-dynamic";

const dayDiff = (iso: string) => Math.round((Date.parse(`${hariIni(new Date(iso))}T00:00:00Z`) - Date.parse(`${hariIni()}T00:00:00Z`)) / 86_400_000);

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Tidak diizinkan", { status: 401 });

  const db = createAdminClient();
  const out = { expired: 0, loanReminders: 0, bookingReminders: 0, eventReminders: 0, purgedDocs: 0 };

  const { data: expired } = await db.rpc("expire_bookings");
  out.expired = expired ?? 0;

  // Pengingat tenggat: H-2, hari H, terlambat (F8.2).
  type L = { id: number; due_at: string; reminded_h2_at: string | null; reminded_h0_at: string | null; reminded_late_at: string | null; profiles: { nama: string; email: string }; book_copies: { books: { judul: string } } };
  const { data: loans } = await db.from("loans").select("id, due_at, reminded_h2_at, reminded_h0_at, reminded_late_at, profiles(nama, email), book_copies(books(judul))").is("returned_at", null);
  for (const l of (loans ?? []) as unknown as L[]) {
    const d = dayDiff(l.due_at);
    const rule =
      d === 2 && !l.reminded_h2_at ? { col: "reminded_h2_at", subject: "Pengingat tenggat H-2", line: "dua hari lagi tenggat pengembalian" }
      : d === 0 && !l.reminded_h0_at ? { col: "reminded_h0_at", subject: "Tenggat hari ini", line: "hari ini tenggat pengembalian" }
      : d < 0 && !l.reminded_late_at ? { col: "reminded_late_at", subject: "Pengembalian terlambat", line: "pengembalian sudah terlambat" }
      : null;
    if (!rule) continue;
    await sendMail({ to: l.profiles.email, subject: rule.subject, lines: [`Halo ${l.profiles.nama}, ${rule.line}: "${l.book_copies.books.judul}".`, `Tenggat: ${tanggalPanjang(l.due_at)}.`] });
    await db.from("loans").update({ [rule.col]: new Date().toISOString() }).eq("id", l.id);
    out.loanReminders++;
  }

  // Pengingat H-1 batas ambil booking (F4.5).
  type B = { id: number; expires_at: string; profiles: { nama: string; email: string }; book_copies: { books: { judul: string } } };
  const soon = new Date(Date.now() + 36 * 3600_000).toISOString();
  const { data: bookings } = await db.from("bookings").select("id, expires_at, profiles(nama, email), book_copies(books(judul))")
    .eq("status", "active").is("reminded_at", null).lt("expires_at", soon).gt("expires_at", new Date().toISOString());
  for (const b of (bookings ?? []) as unknown as B[]) {
    await sendMail({ to: b.profiles.email, subject: "Pengingat booking", lines: [`Booking "${b.book_copies.books.judul}" berakhir ${tanggalPanjang(b.expires_at)} ${jam(b.expires_at)} WIB. Segera ambil di kios.`] });
    await db.from("bookings").update({ reminded_at: new Date().toISOString() }).eq("id", b.id);
    out.bookingReminders++;
  }

  // Pengingat acara H-1 (F7.5).
  const { data: events } = await db.from("events").select("id, judul, mulai, event_registrations(nama, email, status)").is("reminded_at", null).gt("mulai", new Date().toISOString());
  for (const e of events ?? []) {
    if (dayDiff(e.mulai) !== 1) continue;
    for (const r of (e.event_registrations as { nama: string; email: string; status: string }[]).filter((r) => r.status === "registered")) {
      await sendMail({ to: r.email, subject: "Pengingat acara besok", lines: [`Halo ${r.nama}, "${e.judul}" dimulai besok pukul ${jam(e.mulai)} WIB.`] });
      out.eventReminders++;
    }
    await db.from("events").update({ reminded_at: new Date().toISOString() }).eq("id", e.id);
  }

  // Hapus foto KTP 30 hari setelah akun aktif (UU PDP).
  const { data: docs } = await db.from("member_documents").select("id, path").lt("delete_after", new Date().toISOString());
  if (docs?.length) {
    await db.storage.from("member-docs").remove(docs.map((d) => d.path));
    await db.from("member_documents").delete().in("id", docs.map((d) => d.id));
    out.purgedDocs = docs.length;
  }

  return NextResponse.json({ ok: true, ...out });
}
