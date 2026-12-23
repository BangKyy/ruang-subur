import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash } from "@/components/Flash";
import { tanggalPendek } from "@/lib/format";
import { setMemberStatus } from "../actions";

type Row = { id: string; nama: string; email: string; hp: string | null; member_no: string | null; status: string; created_at: string; rejection_reason: string | null; member_documents: { id: number }[] };

export default async function Anggota({ searchParams }: { searchParams: Promise<{ status?: string; ok?: string; err?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = ["pending", "active", "frozen"].includes(sp.status ?? "") ? sp.status! : "pending";
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("id, nama, email, hp, member_no, status, created_at, rejection_reason, member_documents(id)")
    .eq("role", "member").eq("status", status).order("created_at", { ascending: false }).limit(100);

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Anggota</h1>
      <nav className="mt-4 flex gap-2 text-sm">
        {[["pending", "Menunggu"], ["active", "Aktif"], ["frozen", "Dibekukan"]].map(([s, l]) => (
          <Link key={s} href={`/admin/anggota?status=${s}`} className={s === status ? "btn" : "btn-ghost"}>{l}</Link>
        ))}
      </nav>

      <ul className="mt-6 space-y-3">
        {(data as unknown as Row[])?.length ? (data as unknown as Row[]).map((m) => (
          <li key={m.id} className="rounded border border-ink/10 bg-white p-4">
            <p className="font-semibold">{m.nama} {m.member_no && <span className="text-ink/60">· {m.member_no}</span>}</p>
            <p className="text-sm text-ink/70">{m.email} · {m.hp} · daftar {tanggalPendek(m.created_at)}</p>
            {m.rejection_reason && <p className="text-sm text-red-800">Ditolak: {m.rejection_reason}</p>}
            <div className="mt-3 flex flex-wrap items-end gap-2">
              {m.member_documents[0] && <Link target="_blank" href={`/admin/dokumen/${m.member_documents[0].id}`} className="btn-ghost text-sm">Lihat KTP</Link>}
              {m.status !== "active" && (
                <form action={setMemberStatus}><input type="hidden" name="user_id" value={m.id} /><input type="hidden" name="status" value="active" /><button className="btn text-sm">Aktifkan</button></form>
              )}
              {m.status === "active" && (
                <form action={setMemberStatus}><input type="hidden" name="user_id" value={m.id} /><input type="hidden" name="status" value="frozen" /><button className="btn-ghost text-sm">Bekukan</button></form>
              )}
              {m.status === "pending" && (
                <form action={setMemberStatus} className="flex gap-2">
                  <input type="hidden" name="user_id" value={m.id} /><input type="hidden" name="status" value="pending" />
                  <input name="alasan" placeholder="Alasan penolakan" aria-label="Alasan penolakan" className="input text-sm" required />
                  <button className="btn-ghost text-sm">Tolak</button>
                </form>
              )}
            </div>
          </li>
        )) : <li className="text-ink/70">Tidak ada anggota di status ini.</li>}
      </ul>
    </>
  );
}
