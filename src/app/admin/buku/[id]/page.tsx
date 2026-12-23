import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { coverUrl } from "@/lib/format";
import { addCopy, addImage, deleteBook, deleteImage, saveBook, setCopyStatus } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> };

export default async function BukuForm({ params, searchParams }: Props) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "baru";
  if (!isNew && !Number.isInteger(Number(id))) notFound();

  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id, nama, kode").order("nama");
  const book = isNew ? null : (await supabase.from("books").select("*").eq("id", Number(id)).maybeSingle()).data;
  if (!isNew && !book) notFound();
  const [{ data: copies }, { data: images }] = isNew ? [{ data: [] }, { data: [] }] : await Promise.all([
    supabase.from("book_copies").select("id, kode, lokasi_rak, status").eq("book_id", Number(id)).order("id"),
    supabase.from("book_images").select("id, path, jenis").eq("book_id", Number(id)).order("urutan"),
  ]);

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">{isNew ? "Tambah buku" : "Ubah buku"}</h1>

      <form action={saveBook} className="mt-6 grid max-w-3xl gap-3 md:grid-cols-2">
        <input type="hidden" name="id" value={book?.id ?? ""} />
        <div><label className="label" htmlFor="category_id">Kategori</label>
          <select id="category_id" name="category_id" defaultValue={book?.category_id} className="input" required>
            {categories?.map((c) => <option key={c.id} value={c.id}>{c.kode} · {c.nama}</option>)}
          </select></div>
        <div><label className="label" htmlFor="mode">Mode</label>
          <select id="mode" name="mode" defaultValue={book?.mode ?? "pinjam"} className="input"><option value="pinjam">Bisa dipinjam</option><option value="baca_di_tempat">Baca di tempat</option></select></div>
        <div className="md:col-span-2"><label className="label" htmlFor="judul">Judul</label><input id="judul" name="judul" defaultValue={book?.judul} className="input" required /></div>
        <div><label className="label" htmlFor="penulis">Penulis</label><input id="penulis" name="penulis" defaultValue={book?.penulis} className="input" required /></div>
        <div><label className="label" htmlFor="penerbit">Penerbit</label><input id="penerbit" name="penerbit" defaultValue={book?.penerbit ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="tahun">Tahun</label><input id="tahun" type="number" name="tahun" defaultValue={book?.tahun ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="halaman">Halaman</label><input id="halaman" type="number" name="halaman" defaultValue={book?.halaman ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="bahasa">Bahasa</label><input id="bahasa" name="bahasa" defaultValue={book?.bahasa ?? "Indonesia"} className="input" /></div>
        <div><label className="label" htmlFor="isbn">ISBN</label><input id="isbn" name="isbn" defaultValue={book?.isbn ?? ""} className="input" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="sinopsis">Sinopsis</label><textarea id="sinopsis" name="sinopsis" defaultValue={book?.sinopsis ?? ""} rows={4} className="input" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="catatan_kurator">Catatan kurator</label><textarea id="catatan_kurator" name="catatan_kurator" defaultValue={book?.catatan_kurator ?? ""} rows={3} className="input" /></div>
        {isNew && (
          <>
            <div><label className="label" htmlFor="jumlah">Jumlah eksemplar</label><input id="jumlah" type="number" name="jumlah" min={1} max={20} defaultValue={1} className="input" /></div>
            <div><label className="label" htmlFor="lokasi_rak">Lokasi rak</label><input id="lokasi_rak" name="lokasi_rak" className="input" /></div>
          </>
        )}
        <div className="md:col-span-2"><button className="btn">Simpan</button></div>
      </form>

      {book && (
        <>
          <section className="mt-10 max-w-3xl">
            <h2 className="text-xl font-semibold">Eksemplar</h2>
            <ul className="mt-2 space-y-2">
              {copies?.map((c) => (
                <li key={c.id} className="flex items-center gap-3 text-sm">
                  <strong>{c.kode}</strong> <span>{c.lokasi_rak}</span> <span className="text-ink/60">{c.status}</span>
                  {(c.status === "available" || c.status === "lost") && (
                    <form action={setCopyStatus}>
                      <input type="hidden" name="id" value={c.id} /><input type="hidden" name="book_id" value={book.id} />
                      <input type="hidden" name="status" value={c.status === "lost" ? "available" : "lost"} />
                      <button className="underline">{c.status === "lost" ? "Tandai ada" : "Tandai hilang"}</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={addCopy} className="mt-3 flex gap-2">
              <input type="hidden" name="book_id" value={book.id} />
              <input name="lokasi_rak" placeholder="Lokasi rak" aria-label="Lokasi rak" className="input max-w-xs" />
              <button className="btn-ghost">Tambah eksemplar</button>
            </form>
          </section>

          <section className="mt-10 max-w-3xl">
            <h2 className="text-xl font-semibold">Sampul &amp; preview (maks 3)</h2>
            <ul className="mt-2 flex flex-wrap gap-4">
              {images?.map((i) => (
                <li key={i.id} className="w-32 text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverUrl(i.path)!} alt={i.jenis} className="w-full rounded" />
                  <span>{i.jenis}</span>
                  <form action={deleteImage}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="book_id" value={book.id} /><button className="ml-2 underline">Hapus</button></form>
                </li>
              ))}
            </ul>
            <form action={addImage} className="mt-3 flex flex-wrap items-center gap-2">
              <input type="hidden" name="book_id" value={book.id} />
              <input type="file" name="file" accept="image/*" aria-label="Gambar" required />
              <select name="jenis" aria-label="Jenis gambar" className="input max-w-40"><option value="sampul">Sampul</option><option value="daftar isi">Daftar isi</option><option value="contoh">Halaman contoh</option></select>
              <button className="btn-ghost">Unggah</button>
            </form>
          </section>

          <form action={deleteBook} className="mt-10"><input type="hidden" name="id" value={book.id} /><button className="text-sm text-red-800 underline">Hapus buku ini</button></form>
        </>
      )}
    </>
  );
}
