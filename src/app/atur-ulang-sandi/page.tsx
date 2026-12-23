import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { Flash } from "@/components/Flash";
import { resetPassword } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Atur ulang kata sandi", robots: { index: false } };

// Sesi sementara dibuat oleh /auth/confirm (type=recovery); tanpa sesi → minta masuk/tautan baru.
export default async function Atur({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireProfile("/atur-ulang-sandi");
  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Atur ulang kata sandi</h1>
      <form action={resetPassword} className="mt-6 max-w-sm space-y-3">
        <div><label className="label" htmlFor="password">Kata sandi baru</label><input id="password" type="password" name="password" minLength={8} className="input" required /></div>
        <div><label className="label" htmlFor="password2">Ulangi</label><input id="password2" type="password" name="password2" className="input" required /></div>
        <button className="btn">Simpan</button>
      </form>
    </>
  );
}
