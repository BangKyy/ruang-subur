import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BookCard, type BookRow } from "@/components/BookCard";
import { tanggalJam } from "@/lib/format";

export default async function Home() {
  const supabase = await createClient();
  const [{ data: books }, { data: events }, { data: categories }] = await Promise.all([
    supabase.rpc("search_books", { p_limit: 6 }),
    supabase.from("events").select("judul, slug, mulai").gte("mulai", new Date().toISOString()).order("mulai").limit(3),
    supabase.from("categories").select("nama, slug").order("nama"),
  ]);

  return (
    <>
      <section className="py-8 text-center">
        <p className="text-sm tracking-widest text-ink/60">間 · MA</p>
        <h1 className="mt-2 text-4xl font-bold">Biar ide tumbuh subur.</h1>
        <p className="mx-auto mt-3 max-w-xl text-ink/80">
          Perpustakaan kecil dan ruang baca milik Sumur Creative untuk orang kreatif: desain, seni, filsafat, marcom, ilustrasi, komik, majalah, novel.
        </p>
        <form action="/katalog" className="mx-auto mt-6 flex max-w-md gap-2" role="search">
          <input name="q" className="input" placeholder="Cari judul, penulis, topik" aria-label="Cari buku" />
          <button className="btn">Cari</button>
        </form>
        <p className="mt-4"><Link className="btn-ghost" href="/reservasi">Pesan kursi</Link></p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Kategori</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {categories?.map((c) => (
            <li key={c.slug}><Link className="btn-ghost text-sm" href={`/katalog?kategori=${c.slug}`}>{c.nama}</Link></li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Baru masuk rak</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-3">
          {books?.length ? (books as BookRow[]).map((b) => <BookCard key={b.id} book={b} />) : <p className="col-span-full text-ink/70">Koleksi sedang disiapkan.</p>}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Agenda terdekat</h2>
        <ul className="mt-3 space-y-2">
          {events?.length ? events.map((e) => (
            <li key={e.slug}><Link className="underline" href={`/agenda/${e.slug}`}>{e.judul}</Link> · {tanggalJam(e.mulai)}</li>
          )) : <li className="text-ink/70">Belum ada acara terjadwal.</li>}
        </ul>
      </section>
    </>
  );
}
