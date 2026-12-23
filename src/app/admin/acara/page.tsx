import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { tanggalJam } from "@/lib/format";

export default async function AcaraAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const { data } = await (await createClient()).from("events").select("id, judul, mulai, kuota, terdaftar").order("mulai", { ascending: false }).limit(100);

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Acara</h1>
        <Link href="/admin/acara/baru" className="btn">Tambah acara</Link>
      </div>
      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b border-ink/20"><th className="py-2">Judul</th><th>Waktu</th><th>Terdaftar</th><th /></tr></thead>
        <tbody>
          {data?.map((e) => (
            <tr key={e.id} className="border-b border-ink/10">
              <td className="py-2">{e.judul}</td><td>{tanggalJam(e.mulai)}</td><td>{e.terdaftar} / {e.kuota}</td>
              <td className="space-x-3 text-right">
                <Link className="underline" href={`/admin/acara/${e.id}`}>Ubah</Link>
                <a className="underline" href={`/admin/acara/${e.id}/peserta`}>Peserta (CSV)</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
