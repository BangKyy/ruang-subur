import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const items = [
    ["/admin", "Ringkasan", true],
    ["/admin/anggota", "Anggota", me.role === "admin"],
    ["/admin/buku", "Buku", true],
    ["/admin/acara", "Acara", true],
    ["/admin/pinjaman", "Pinjaman", me.role === "admin"],
    ["/admin/pengaturan", "Pengaturan", me.role === "admin"],
    ["/admin/log", "Log", me.role === "admin"],
  ] as const;

  return (
    <div>
      <nav aria-label="Admin" className="mb-6 flex flex-wrap gap-2 border-b border-ink/10 pb-3 text-sm">
        {items.filter(([, , show]) => show).map(([href, label]) => <Link key={href} href={href} className="btn-ghost">{label}</Link>)}
        <span className="ml-auto self-center text-ink/60">{me.nama} · {me.role}</span>
      </nav>
      {children}
    </div>
  );
}
