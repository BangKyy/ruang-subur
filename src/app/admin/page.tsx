import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { hariIni } from "@/lib/format";

export default async function Ringkasan() {
  const me = await getProfile();
  const supabase = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const head = { count: "exact", head: true } as const;

  // RLS: Kurator tidak bisa membaca tabel ini, jadi angkanya hanya untuk Admin.
  const isAdmin = me?.role === "admin";
  const [pending, loans, overdue, bookings, today, books, events] = await Promise.all([
    isAdmin ? count(supabase.from("profiles").select("id", head).eq("status", "pending").eq("role", "member")) : 0,
    isAdmin ? count(supabase.from("loans").select("id", head).is("returned_at", null)) : 0,
    isAdmin ? count(supabase.from("loans").select("id", head).is("returned_at", null).lt("due_at", new Date().toISOString())) : 0,
    isAdmin ? count(supabase.from("bookings").select("id", head).eq("status", "active")) : 0,
    isAdmin ? count(supabase.from("reservations").select("id", head).eq("status", "confirmed").eq("tanggal", hariIni())) : 0,
    count(supabase.from("books").select("id", head)),
    count(supabase.from("events").select("id", head).gte("mulai", new Date().toISOString())),
  ]);

  const cards: [string, number, string | null][] = [
    ["Menunggu verifikasi", pending, "/admin/anggota"],
    ["Pinjaman aktif", loans, "/admin/pinjaman"],
    ["Terlambat", overdue, "/admin/pinjaman"],
    ["Booking aktif", bookings, null],
    ["Reservasi hari ini", today, null],
    ["Judul buku", books, "/admin/buku"],
    ["Acara mendatang", events, "/admin/acara"],
  ];

  return (
    <>
      <h1 className="text-3xl font-bold">Ringkasan</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {cards.filter(([, , href]) => isAdmin || href === "/admin/buku" || href === "/admin/acara").map(([label, n, href]) => {
          const body = <><p className="text-3xl font-bold">{n}</p><p className="text-sm text-ink/70">{label}</p></>;
          return href ? <Link key={label} href={href} className="rounded border border-ink/10 bg-white p-4 hover:shadow">{body}</Link>
            : <div key={label} className="rounded border border-ink/10 bg-white p-4">{body}</div>;
        })}
      </div>
    </>
  );
}
