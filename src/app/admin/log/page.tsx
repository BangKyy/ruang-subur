import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { tanggalJam } from "@/lib/format";

export default async function Log() {
  await requireAdmin();
  const { data } = await (await createClient()).from("activity_log").select("id, aksi, subjek, detail, created_at, profiles(nama)").order("created_at", { ascending: false }).limit(200);

  return (
    <>
      <h1 className="text-3xl font-bold">Log aktivitas</h1>
      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b border-ink/20"><th className="py-2">Waktu</th><th>Oleh</th><th>Aksi</th><th>Subjek</th></tr></thead>
        <tbody>
          {(data as unknown as { id: number; aksi: string; subjek: string | null; created_at: string; profiles: { nama: string } | null }[])?.map((l) => (
            <tr key={l.id} className="border-b border-ink/10"><td className="py-2">{tanggalJam(l.created_at)}</td><td>{l.profiles?.nama ?? "—"}</td><td>{l.aksi}</td><td>{l.subjek}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
