import type { Metadata } from "next";
import Link from "next/link";
import { Flash } from "@/components/Flash";
import { register } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Daftar anggota" };

export default async function Daftar({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <Flash err={sp.err} />
      <h1 className="text-3xl font-bold">Daftar Kartu Subur</h1>
      <form action={register} className="mt-6 max-w-md space-y-3">
        <div><label className="label" htmlFor="nama">Nama</label><input id="nama" name="nama" className="input" required /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" name="email" className="input" required /></div>
        <div><label className="label" htmlFor="hp">Nomor HP</label><input id="hp" name="hp" inputMode="tel" className="input" required /></div>
        <div><label className="label" htmlFor="password">Kata sandi (min. 8)</label><input id="password" type="password" name="password" minLength={8} className="input" required /></div>
        <div><label className="label" htmlFor="password2">Ulangi kata sandi</label><input id="password2" type="password" name="password2" className="input" required /></div>
        <div>
          <label className="label" htmlFor="jenis">Jenis identitas</label>
          <select id="jenis" name="jenis" className="input"><option value="KTP">KTP</option><option value="kartu pelajar">Kartu pelajar</option></select>
        </div>
        <div>
          <label className="label" htmlFor="dokumen">Foto identitas (JPG/PNG, maks 2 MB)</label>
          <input id="dokumen" type="file" name="dokumen" accept="image/jpeg,image/png" className="input" required />
        </div>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" name="setuju" required /> <span>Saya setuju dengan <Link className="underline" href="/syarat">syarat keanggotaan</Link>.</span>
        </label>
        <button className="btn">Daftar</button>
      </form>
    </>
  );
}
