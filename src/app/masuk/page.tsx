import type { Metadata } from "next";
import Link from "next/link";
import { Flash } from "@/components/Flash";
import { login } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Masuk" };

export default async function Masuk({ searchParams }: { searchParams: Promise<{ next?: string; ok?: string; err?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-3xl font-bold">Masuk</h1>
      <form action={login} className="mt-6 max-w-sm space-y-3">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" name="email" className="input" required autoFocus /></div>
        <div><label className="label" htmlFor="password">Kata sandi</label><input id="password" type="password" name="password" className="input" required /></div>
        <button className="btn">Masuk</button>
        <p className="text-sm">
          <Link className="underline" href="/lupa-sandi">Lupa kata sandi?</Link> · <Link className="underline" href="/daftar">Belum punya akun?</Link>
        </p>
      </form>
    </>
  );
}
