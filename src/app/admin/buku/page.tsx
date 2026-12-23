import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { STATUS_BUKU } from "@/lib/format";
import { importBooks } from "../actions";

export default async function BukuAdmin({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; err?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("book_listing").select("id, judul, penulis, kategori_kode, status, kode_rak").order("created_at", { ascending: false }).limit(100);
  if (sp.q) q = q.ilike("judul", `%${sp.q.replace(/[%_]/g, "\\$&")}%`);
  const { data } = await q;

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Buku</h1>
        <Link href="/admin/buku/baru" className="btn">Tambah buku</Link>
      </div>
      <form className="mt-4 flex gap-2"><input name="q" defaultValue={sp.q} placeholder="Cari judul" aria-label="Cari judul" className="input max-w-sm" /><button className="btn-ghost">Cari</button></form>

      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b border-ink/20"><th className="py-2">Judul</th><th>Penulis</th><th>Kode</th><th>Status</th><th /></tr></thead>
        <tbody>
          {data?.map((b) => (
            <tr key={b.id} className="border-b border-ink/10">
              <td className="py-2">{b.judul}</td><td>{b.penulis}</td><td>{b.kode_rak}</td><td>{STATUS_BUKU[b.status]}</td>
              <td className="space-x-3 text-right"><Link className="underline" href={`/admin/buku/${b.id}`}>Ubah</Link><Link className="underline" target="_blank" href={`/admin/label/${b.id}`}>Label QR</Link></td>
            </tr>
          ))}
        </tbody>
      </table>

      <form action={importBooks} className="mt-10 max-w-md space-y-2 rounded border border-ink/10 bg-white p-4">
        <h2 className="font-semibold">Impor CSV</h2>
        <p className="text-sm text-ink/70">Kolom: kode_kategori, judul, penulis, penerbit, tahun, halaman, bahasa, isbn, sinopsis, catatan_kurator, mode, lokasi_rak, jumlah_eksemplar. Kode kategori: GD, AP, JP, MC, IC, MG, NV.</p>
        <input type="file" name="csv" accept=".csv,text/csv" aria-label="File CSV" required />
        <button className="btn">Impor</button>
      </form>
    </>
  );
}
