import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { deleteEvent, saveEvent } from "../../actions";

/** timestamptz → "YYYY-MM-DDTHH:mm" di zona Jakarta untuk input datetime-local. */
const local = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" }).format(new Date(iso)).replace(" ", "T") : "";

export default async function AcaraForm({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === "baru";
  if (!isNew && !Number.isInteger(Number(id))) notFound();

  const e = isNew ? null : (await (await createClient()).from("events").select("*").eq("id", Number(id)).maybeSingle()).data;
  if (!isNew && !e) notFound();

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">{isNew ? "Tambah acara" : "Ubah acara"}</h1>
      <form action={saveEvent} className="mt-6 grid max-w-3xl gap-3 md:grid-cols-2">
        <input type="hidden" name="id" value={e?.id ?? ""} />
        <div className="md:col-span-2"><label className="label" htmlFor="judul">Judul</label><input id="judul" name="judul" defaultValue={e?.judul} className="input" required /></div>
        <div><label className="label" htmlFor="slug">Slug (URL)</label><input id="slug" name="slug" defaultValue={e?.slug} className="input" required pattern="[a-z0-9-]+" /></div>
        <div><label className="label" htmlFor="jenis">Jenis</label><input id="jenis" name="jenis" defaultValue={e?.jenis ?? "diskusi"} className="input" /></div>
        <div><label className="label" htmlFor="mulai">Mulai (WIB)</label><input id="mulai" type="datetime-local" name="mulai" defaultValue={local(e?.mulai ?? null)} className="input" required /></div>
        <div><label className="label" htmlFor="selesai">Selesai (WIB)</label><input id="selesai" type="datetime-local" name="selesai" defaultValue={local(e?.selesai ?? null)} className="input" /></div>
        <div><label className="label" htmlFor="kuota">Kuota</label><input id="kuota" type="number" name="kuota" min={0} defaultValue={e?.kuota ?? 20} className="input" /></div>
        <div><label className="label" htmlFor="biaya">Biaya (Rp)</label><input id="biaya" type="number" name="biaya" min={0} defaultValue={e?.biaya ?? 0} className="input" /></div>
        <div><label className="label" htmlFor="penyelenggara">Penyelenggara</label><input id="penyelenggara" name="penyelenggara" defaultValue={e?.penyelenggara ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="perlu_dibawa">Yang perlu dibawa</label><input id="perlu_dibawa" name="perlu_dibawa" defaultValue={e?.perlu_dibawa ?? ""} className="input" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="deskripsi">Deskripsi</label><textarea id="deskripsi" name="deskripsi" defaultValue={e?.deskripsi ?? ""} rows={5} className="input" /></div>
        <div className="md:col-span-2"><button className="btn">Simpan</button></div>
      </form>
      {e && <form action={deleteEvent} className="mt-8"><input type="hidden" name="id" value={e.id} /><button className="text-sm text-red-800 underline">Hapus acara ini</button></form>}
    </>
  );
}
