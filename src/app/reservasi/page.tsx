import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { hariIni, jamSlot, tanggalPanjang } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { reserve } from "@/app/actions/public";

export const metadata: Metadata = { title: "Reservasi kunjungan" };

type SP = Promise<{ tanggal?: string; ok?: string; err?: string }>;
type Slot = { slot_id: number; jam_mulai: string; jam_selesai: string; sisa: number };

export default async function Reservasi({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(sp.tanggal ?? "") ? sp.tanggal! : hariIni();
  const supabase = await createClient();
  const me = await getProfile();

  const { data } = await supabase.rpc("slot_availability", { p_tanggal: tanggal });
  const slots = (data ?? []) as Slot[];

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Pesan kursi</h1>
      <p className="mt-1 text-ink/70">Buka Selasa–Sabtu. Kapasitas 12 kursi per slot.</p>

      <form className="mt-6 flex items-end gap-2">
        <div>
          <label className="label" htmlFor="tanggal">Tanggal</label>
          <input id="tanggal" type="date" name="tanggal" defaultValue={tanggal} min={hariIni()} className="input" />
        </div>
        <button className="btn-ghost">Lihat slot</button>
      </form>

      {!slots.length ? (
        <p className="mt-6 rounded bg-ink/5 p-4">Ruang Subur tutup pada {tanggalPanjang(`${tanggal}T00:00:00+07:00`)}. Pilih Selasa–Sabtu lain.</p>
      ) : (
        <form action={reserve} className="mt-6 max-w-md space-y-4">
          <input type="hidden" name="tanggal" value={tanggal} />
          <fieldset>
            <legend className="label">Slot jam, {tanggalPanjang(`${tanggal}T00:00:00+07:00`)}</legend>
            {slots.map((s) => (
              <label key={s.slot_id} className={`mb-2 flex items-center justify-between rounded border border-ink/20 bg-white px-3 py-2 ${s.sisa < 1 ? "opacity-50" : ""}`}>
                <span><input type="radio" name="time_slot_id" value={s.slot_id} required disabled={s.sisa < 1} /> {jamSlot(s.jam_mulai)}–{jamSlot(s.jam_selesai)}</span>
                <span className="text-sm">{s.sisa < 1 ? "Penuh" : `Sisa ${s.sisa} kursi`}</span>
              </label>
            ))}
          </fieldset>
          <div>
            <label className="label" htmlFor="jumlah">Jumlah orang</label>
            <input id="jumlah" type="number" name="jumlah_orang" min={1} max={12} defaultValue={1} className="input" required />
          </div>
          {me ? <p className="text-sm">Reservasi atas nama {me.nama}.</p> : (
            <>
              <div><label className="label" htmlFor="nama">Nama</label><input id="nama" name="nama" className="input" required /></div>
              <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" name="email" className="input" required /></div>
            </>
          )}
          <button className="btn">Pesan</button>
        </form>
      )}
    </>
  );
}
