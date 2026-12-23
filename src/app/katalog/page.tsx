import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BookCard, type BookRow } from "@/components/BookCard";

export const metadata: Metadata = { title: "Katalog" };

const PER_PAGE = 24;
type SP = Promise<Record<string, string | undefined>>;

export default async function Katalog({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.hal) || 1);
  const supabase = await createClient();

  const [{ data: rows }, { data: categories }, { data: langs }] = await Promise.all([
    supabase.rpc("search_books", {
      p_q: sp.q ?? null, p_kategori: sp.kategori ?? null, p_status: sp.status ?? null,
      p_bahasa: sp.bahasa ?? null, p_urut: sp.urut ?? null, p_limit: PER_PAGE, p_offset: (page - 1) * PER_PAGE,
    }),
    supabase.from("categories").select("nama, slug").order("nama"),
    supabase.from("books").select("bahasa"),
  ]);

  const books = (rows ?? []) as (BookRow & { total: number })[];
  const total = books[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const languages = [...new Set((langs ?? []).map((l) => l.bahasa))].sort();

  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "hal" && v) as [string, string][]);
    if (p > 1) q.set("hal", String(p));
    return `/katalog?${q}`;
  };

  return (
    <>
      <h1 className="text-3xl font-bold">Katalog</h1>
      <form className="mt-4 grid gap-3 md:grid-cols-5" role="search">
        <input name="q" defaultValue={sp.q} className="input md:col-span-2" placeholder="Judul, penulis, topik" aria-label="Cari" />
        <select name="kategori" defaultValue={sp.kategori ?? ""} className="input" aria-label="Kategori">
          <option value="">Semua kategori</option>
          {categories?.map((c) => <option key={c.slug} value={c.slug}>{c.nama}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className="input" aria-label="Status">
          <option value="">Semua status</option>
          <option value="tersedia">Tersedia</option>
          <option value="dipinjam">Dipinjam</option>
          <option value="baca_di_tempat">Baca di tempat</option>
        </select>
        <select name="bahasa" defaultValue={sp.bahasa ?? ""} className="input" aria-label="Bahasa">
          <option value="">Semua bahasa</option>
          {languages.map((l) => <option key={l}>{l}</option>)}
        </select>
        <select name="urut" defaultValue={sp.urut ?? ""} className="input" aria-label="Urutkan">
          <option value="">Terbaru masuk rak</option>
          <option value="judul">Judul A–Z</option>
        </select>
        <button className="btn">Terapkan</button>
      </form>

      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {books.length ? books.map((b) => <BookCard key={b.id} book={b} />) : (
          <div className="col-span-full">
            <p>Belum ada buku yang cocok. Coba kategori ini:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {categories?.map((c) => <li key={c.slug}><Link className="btn-ghost text-sm" href={`/katalog?kategori=${c.slug}`}>{c.nama}</Link></li>)}
            </ul>
          </div>
        )}
      </div>

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-4" aria-label="Halaman">
          {page > 1 && <Link className="btn-ghost" href={href(page - 1)}>← Sebelumnya</Link>}
          <span className="text-sm">Halaman {page} dari {pages}</span>
          {page < pages && <Link className="btn-ghost" href={href(page + 1)}>Berikutnya →</Link>}
        </nav>
      )}
    </>
  );
}
