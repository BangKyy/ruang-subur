import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { jamSlot, tanggalPanjang } from "@/lib/format";
import { addClosedDate, removeClosedDate, saveSetting, saveSlot } from "../actions";

const HARI = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const LABEL: Record<string, string> = {
  loan_days: "Lama pinjam (hari)", max_active: "Maks booking + pinjaman per anggota", booking_hold_days: "Lama booking ditahan (hari)",
  pin_max_attempts: "PIN salah sebelum terkunci", pin_lock_minutes: "Lama kunci kios (menit)", kiosk_idle_seconds: "Kios keluar otomatis (detik)",
  ktp_retention_days: "Hapus foto KTP setelah aktif (hari)",
};

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: slots }, { data: closed }, { data: settings }] = await Promise.all([
    supabase.from("time_slots").select("*").order("hari").order("jam_mulai"),
    supabase.from("closed_dates").select("*").gte("tanggal", new Date().toISOString().slice(0, 10)).order("tanggal"),
    supabase.from("settings").select("*").order("key"),
  ]);

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Pengaturan</h1>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Tanggal tutup</h2>
        <form action={addClosedDate} className="mt-2 flex flex-wrap gap-2">
          <input type="date" name="tanggal" aria-label="Tanggal" className="input max-w-44" required />
          <input name="alasan" placeholder="Alasan (libur, acara privat)" aria-label="Alasan" className="input max-w-xs" />
          <button className="btn">Tutup tanggal</button>
        </form>
        <ul className="mt-3 space-y-1 text-sm">
          {closed?.map((c) => (
            <li key={c.tanggal} className="flex items-center gap-3">{tanggalPanjang(`${c.tanggal}T00:00:00+07:00`)} {c.alasan && <span className="text-ink/60">· {c.alasan}</span>}
              <form action={removeClosedDate}><input type="hidden" name="tanggal" value={c.tanggal} /><button className="underline">Buka lagi</button></form></li>
          ))}
          {!closed?.length && <li className="text-ink/70">Tidak ada tanggal tutup.</li>}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Slot reservasi</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {slots?.map((s) => (
            <li key={s.id}>
              <form action={saveSlot} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={s.id} />
                <span className="w-32">{HARI[s.hari]} {jamSlot(s.jam_mulai)}–{jamSlot(s.jam_selesai)}</span>
                <label>Kapasitas <input type="number" name="kapasitas" min={1} defaultValue={s.kapasitas} className="input inline w-20" /></label>
                <label><input type="checkbox" name="aktif" defaultChecked={s.aktif} /> Aktif</label>
                <button className="btn-ghost">Simpan</button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Aturan perpustakaan</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {settings?.map((s) => (
            <li key={s.key}>
              <form action={saveSetting} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="key" value={s.key} />
                <span className="w-72">{LABEL[s.key] ?? s.key}</span>
                <input type="number" name="value" min={1} defaultValue={s.value} aria-label={LABEL[s.key]} className="input w-24" />
                <button className="btn-ghost">Simpan</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
