import Link from "next/link";
import { getProfile } from "@/lib/auth";
import { logout } from "@/app/actions/auth";

export async function Nav() {
  const me = await getProfile();
  const links = (
    <>
      <li><Link href="/katalog">Katalog</Link></li>
      <li><Link href="/agenda">Agenda</Link></li>
      <li><Link href="/reservasi">Reservasi</Link></li>
      <li><Link href="/kunjungi">Kunjungi</Link></li>
      {me ? (
        <>
          <li><Link href="/akun" className="font-semibold">Akun</Link></li>
          {(me.role === "admin" || me.role === "curator") && <li><Link href="/admin">Admin</Link></li>}
          <li><form action={logout}><button type="submit">Keluar</button></form></li>
        </>
      ) : (
        <>
          <li><Link href="/masuk">Masuk</Link></li>
          <li><Link href="/daftar" className="rounded bg-brick px-3 py-1 text-white">Daftar</Link></li>
        </>
      )}
    </>
  );

  return (
    <header className="border-b border-ink/10">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4" aria-label="Utama">
        <Link href="/" className="text-lg font-bold tracking-tight text-brick">Ruang Subur</Link>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">{links}</ul>
      </nav>
    </header>
  );
}
