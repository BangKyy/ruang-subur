import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { tanggalPanjang, tanggalJam } from "@/lib/format";
import { returnLoan } from "../actions";

type Loan = { id: number; due_at: string; profiles: { nama: string; member_no: string | null }; book_copies: { kode: string; books: { judul: string } } };
type Booking = { id: number; expires_at: string; profiles: { nama: string; member_no: string | null }; book_copies: { kode: string; books: { judul: string } } };

export default async function Pinjaman({ searchParams }: { searchParams: Promise<{ filter?: string; ok?: string; err?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const sel = "id, profiles(nama, member_no), book_copies(kode, books(judul))";

  let lq = supabase.from("loans").select(`${sel}, due_at`).is("returned_at", null).order("due_at");
  if (sp.filter === "terlambat") lq = lq.lt("due_at", new Date().toISOString());
  const [{ data: loans }, { data: bookings }] = await Promise.all([
    lq,
    supabase.from("bookings").select(`${sel}, expires_at`).eq("status", "active").order("expires_at"),
  ]);

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Pinjaman</h1>
      <nav className="mt-4 flex gap-2 text-sm">
        <Link className={sp.filter ? "btn-ghost" : "btn"} href="/admin/pinjaman">Aktif</Link>
        <Link className={sp.filter ? "btn" : "btn-ghost"} href="/admin/pinjaman?filter=terlambat">Terlambat</Link>
      </nav>
      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b border-ink/20"><th className="py-2">Anggota</th><th>Buku</th><th>Tenggat</th><th /></tr></thead>
        <tbody>
          {(loans as unknown as Loan[])?.map((l) => (
            <tr key={l.id} className="border-b border-ink/10">
              <td className="py-2">{l.profiles.nama} <span className="text-ink/60">{l.profiles.member_no}</span></td>
              <td>{l.book_copies.books.judul} <span className="text-ink/60">({l.book_copies.kode})</span></td>
              <td className={new Date(l.due_at) < new Date() ? "font-semibold text-red-700" : ""}>{tanggalPanjang(l.due_at)}</td>
              <td className="text-right"><form action={returnLoan}><input type="hidden" name="kode" value={l.book_copies.kode} /><button className="underline">Tandai kembali</button></form></td>
            </tr>
          ))}
          {!loans?.length && <tr><td colSpan={4} className="py-4 text-ink/70">Tidak ada pinjaman.</td></tr>}
        </tbody>
      </table>

      <h2 className="mt-10 text-xl font-semibold">Booking aktif</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {(bookings as unknown as Booking[])?.length ? (bookings as unknown as Booking[]).map((b) => (
          <li key={b.id}>{b.profiles.nama} · {b.book_copies.books.judul} ({b.book_copies.kode}) · sampai {tanggalJam(b.expires_at)}</li>
        )) : <li className="text-ink/70">Tidak ada.</li>}
      </ul>
    </>
  );
}
