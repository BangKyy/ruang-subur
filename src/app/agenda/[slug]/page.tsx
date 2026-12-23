import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { jam, rupiah, tanggalPanjang } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { registerEvent } from "@/app/actions/public";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; err?: string }> };

async function getEvent(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*").eq("slug", slug).maybeSingle();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await getEvent((await params).slug);
  if (!e) return { title: "Acara tidak ditemukan" };
  const description = (e.deskripsi ?? e.judul).slice(0, 150);
  return { title: e.judul, description, openGraph: { title: e.judul, description } };
}

export default async function EventDetail({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const e = await getEvent(slug);
  if (!e) notFound();

  const me = await getProfile();
  const sisa = Math.max(0, e.kuota - e.terdaftar);
  const upcoming = new Date(e.mulai) > new Date();

  const rows: [string, string | null][] = [
    ["Tanggal", tanggalPanjang(e.mulai)],
    ["Jam", `${jam(e.mulai)}${e.selesai ? `–${jam(e.selesai)}` : ""} WIB`],
    ["Penyelenggara", e.penyelenggara],
    ["Biaya", rupiah(e.biaya)],
    ["Sisa kuota", `${sisa} dari ${e.kuota}`],
    ["Yang perlu dibawa", e.perlu_dibawa],
  ];

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="text-sm text-ink/70">{e.jenis}</p>
      <h1 className="text-3xl font-bold">{e.judul}</h1>
      <dl className="mt-4 grid grid-cols-2 gap-y-1 text-sm md:w-2/3">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-ink/60">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {e.deskripsi && <p className="mt-6 whitespace-pre-line">{e.deskripsi}</p>}

      {upcoming ? (
        <form action={registerEvent} className="mt-8 max-w-md space-y-3">
          <input type="hidden" name="slug" value={e.slug} />
          <h2 className="text-xl font-semibold">Daftar</h2>
          {me ? <p className="text-sm">Mendaftar sebagai {me.nama}.</p> : (
            <>
              <div><label className="label" htmlFor="nama">Nama</label><input id="nama" name="nama" className="input" required /></div>
              <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" name="email" className="input" required /></div>
            </>
          )}
          <button className="btn" disabled={sisa < 1}>{sisa < 1 ? "Kuota penuh" : "Daftar"}</button>
        </form>
      ) : <p className="mt-6 text-ink/70">Acara ini sudah selesai.</p>}
    </>
  );
}
