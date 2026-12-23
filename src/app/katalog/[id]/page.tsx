import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { coverUrl, STATUS_BUKU } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { Slider } from "@/components/Slider";
import { bookBook, toggleWishlist } from "@/app/actions/account";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> };

async function getBook(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("book_listing").select("*").eq("id", Number(id)).maybeSingle();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await getBook((await params).id);
  if (!book) return { title: "Buku tidak ditemukan" };
  const cover = coverUrl(book.cover_path);
  const description = (book.sinopsis ?? `${book.judul} oleh ${book.penulis}`).slice(0, 150);
  return { title: book.judul, description, openGraph: { title: book.judul, description, images: cover ? [cover] : [] } };
}

export default async function Detail({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  if (!Number.isInteger(Number(id))) notFound();

  const book = await getBook(id);
  if (!book) notFound();

  const supabase = await createClient();
  const me = await getProfile();
  const [{ data: images }, { data: copies }, wish] = await Promise.all([
    supabase.from("book_images").select("path, jenis").eq("book_id", book.id).order("urutan"),
    supabase.from("book_copies").select("lokasi_rak").eq("book_id", book.id),
    me ? supabase.from("wishlists").select("book_id").eq("book_id", book.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const rak = [...new Set((copies ?? []).map((c) => c.lokasi_rak).filter(Boolean))].join(", ");
  const meta: [string, string | number | null][] = [
    ["Penerbit", book.penerbit], ["Tahun", book.tahun], ["Halaman", book.halaman],
    ["Bahasa", book.bahasa], ["ISBN", book.isbn], ["Lokasi rak", rak || null],
  ];

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="grid gap-8 md:grid-cols-3">
        <Slider judul={book.judul} images={(images ?? []).map((i) => ({ url: coverUrl(i.path)!, jenis: i.jenis }))} />

        <div className="md:col-span-2">
          <p className="text-sm text-ink/70">{book.kategori} · {book.kode_rak ?? "—"}</p>
          <h1 className="text-3xl font-bold">{book.judul}</h1>
          <p className="text-lg">{book.penulis}</p>
          <p className="mt-3"><span className="rounded bg-ink/5 px-2 py-1 text-sm font-semibold">{STATUS_BUKU[book.status]}</span></p>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {meta.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-ink/60">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>

          {book.sinopsis && <><h2 className="mt-6 font-semibold">Sinopsis</h2><p className="mt-1 whitespace-pre-line">{book.sinopsis}</p></>}
          {book.catatan_kurator && <><h2 className="mt-6 font-semibold">Catatan kurator</h2><p className="mt-1 whitespace-pre-line">{book.catatan_kurator}</p></>}

          <div className="mt-6 flex gap-3">
            {me ? (
              <>
                {book.mode === "pinjam" && book.status === "tersedia" && (
                  <form action={bookBook}><input type="hidden" name="book_id" value={book.id} /><button className="btn">Booking</button></form>
                )}
                <form action={toggleWishlist}>
                  <input type="hidden" name="book_id" value={book.id} />
                  <button className="btn-ghost">{wish.data ? "Hapus dari wishlist" : "Wishlist"}</button>
                </form>
              </>
            ) : (
              // Belum masuk: ke halaman Masuk, lalu kembali ke buku ini (F2.5).
              <Link className="btn" href={`/masuk?next=${encodeURIComponent(`/katalog/${book.id}`)}`}>Masuk untuk booking</Link>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
