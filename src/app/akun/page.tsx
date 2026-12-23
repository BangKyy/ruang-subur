import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { qrSvg } from "@/lib/qr";
import { tanggalJam, tanggalPanjang, jamSlot, hariIni } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { BookCard, type BookRow } from "@/components/BookCard";
import { resendVerification } from "@/app/actions/auth";
import { cancelBooking, setPin, updateProfile } from "@/app/actions/account";

export const metadata: Metadata = { title: "Akun", robots: { index: false } };

type Titled = { books: { judul: string } };

export default async function Akun({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await requireProfile("/akun");
  const supabase = await createClient();

  const [loans, bookings, reservations, wishlist] = await Promise.all([
    supabase.from("loans").select("id, due_at, book_copies(kode, books(judul))").is("returned_at", null).eq("user_id", me.id).order("due_at"),
    supabase.from("bookings").select("id, expires_at, book_copies(kode, books(judul))").eq("status", "active").eq("user_id", me.id),
    supabase.from("reservations").select("id, tanggal, jumlah_orang, time_slots(jam_mulai, jam_selesai)").eq("status", "confirmed").eq("user_id", me.id).gte("tanggal", hariIni()).order("tanggal"),
    supabase.from("wishlists").select("book_id").eq("user_id", me.id),
  ]);
  // View tidak punya FK, jadi ambil buku wishlist dengan query terpisah.
  const wishIds = (wishlist.data ?? []).map((w) => w.book_id);
  const { data: wishRows } = wishIds.length
    ? await supabase.from("book_listing").select("id, judul, penulis, kategori_kode, status, kode_rak, cover_path").in("id", wishIds)
    : { data: [] };

  type Copy = { book_copies: { kode: string; books: Titled["books"] } };
  const qr = me.member_no ? await qrSvg(me.member_no) : null;
  const wishBooks = (wishRows ?? []) as BookRow[];

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Halo, {me.nama}</h1>

      {!me.emailVerified && (
        <form action={resendVerification} className="mt-4 rounded bg-yellow-100 p-3 text-sm">
          Emailmu belum terverifikasi. <button className="underline">Kirim ulang tautan</button>
        </form>
      )}
      {me.status === "pending" && (
        <p className="mt-4 rounded bg-yellow-100 p-3 text-sm">
          Akunmu menunggu aktivasi. Datang ke meja Ruang Subur membawa identitas aslimu.
          {me.rejection_reason && <strong> Catatan staf: {me.rejection_reason}</strong>}
        </p>
      )}
      {me.status === "frozen" && <p className="mt-4 rounded bg-red-100 p-3 text-sm">Akunmu dibekukan. Hubungi staf.</p>}

      {me.status === "active" && qr && (
        <>
          <section aria-label="Kartu Subur" className="mt-6 flex items-center gap-6 rounded border border-ink/10 bg-white p-4">
            <div className="h-[140px] w-[140px]" dangerouslySetInnerHTML={{ __html: qr }} />
            <div><p className="text-sm text-ink/60">Kartu Subur</p><p className="text-2xl font-bold">{me.member_no}</p><p>{me.nama}</p></div>
          </section>

          <section className="mt-8 max-w-sm">
            <h2 className="text-xl font-semibold">{me.pin_hash ? "Ganti PIN" : "Buat PIN"} (6 digit)</h2>
            <form action={setPin} className="mt-2 space-y-2">
              {me.pin_hash && <div><label className="label" htmlFor="pw">Kata sandi</label><input id="pw" type="password" name="password" className="input" required /></div>}
              <div><label className="label" htmlFor="pin">PIN</label><input id="pin" name="pin" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} className="input" required /></div>
              <div><label className="label" htmlFor="pin2">Ulangi PIN</label><input id="pin2" name="pin2" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} className="input" required /></div>
              <button className="btn">Simpan PIN</button>
            </form>
          </section>
        </>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Pinjaman aktif</h2>
        <ul className="mt-2 space-y-1">
          {loans.data?.length ? (loans.data as unknown as (Copy & { id: number; due_at: string })[]).map((l) => (
            <li key={l.id}>{l.book_copies.books.judul} · tenggat <span className={new Date(l.due_at) < new Date() ? "font-bold text-red-700" : ""}>{tanggalPanjang(l.due_at)}</span></li>
          )) : <li className="text-ink/70">Tidak ada.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Booking aktif</h2>
        <ul className="mt-2 space-y-2">
          {bookings.data?.length ? (bookings.data as unknown as (Copy & { id: number; expires_at: string })[]).map((b) => (
            <li key={b.id} className="flex items-center gap-3">
              {b.book_copies.books.judul} · ambil sebelum {tanggalJam(b.expires_at)}
              <form action={cancelBooking}><input type="hidden" name="id" value={b.id} /><button className="text-sm underline">Batalkan</button></form>
            </li>
          )) : <li className="text-ink/70">Tidak ada.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Reservasi kunjungan</h2>
        <ul className="mt-2">
          {reservations.data?.length ? (reservations.data as unknown as { id: number; tanggal: string; jumlah_orang: number; time_slots: { jam_mulai: string; jam_selesai: string } }[]).map((r) => (
            <li key={r.id}>{tanggalPanjang(`${r.tanggal}T00:00:00+07:00`)} · {jamSlot(r.time_slots.jam_mulai)}–{jamSlot(r.time_slots.jam_selesai)} · {r.jumlah_orang} orang</li>
          )) : <li className="text-ink/70">Tidak ada.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Wishlist</h2>
        <div className="mt-2 grid grid-cols-2 gap-4 md:grid-cols-4">
          {wishBooks.length ? wishBooks.map((b) => <BookCard key={b.id} book={b} />) : <p className="col-span-full text-ink/70">Kosong.</p>}
        </div>
      </section>

      <section className="mt-8 max-w-sm">
        <h2 className="text-xl font-semibold">Profil</h2>
        <form action={updateProfile} className="mt-2 space-y-2">
          <div><label className="label" htmlFor="nama">Nama</label><input id="nama" name="nama" defaultValue={me.nama} className="input" required /></div>
          <div><label className="label" htmlFor="hp">Nomor HP</label><input id="hp" name="hp" defaultValue={me.hp ?? ""} className="input" required /></div>
          <button className="btn-ghost">Simpan</button>
        </form>
      </section>
    </>
  );
}
