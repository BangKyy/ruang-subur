import type { Metadata } from "next";
import { Flash } from "@/components/Flash";
import { forgotPassword } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Lupa kata sandi" };

export default async function Lupa({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <Flash ok={sp.ok} />
      <h1 className="text-3xl font-bold">Lupa kata sandi</h1>
      <form action={forgotPassword} className="mt-6 max-w-sm space-y-3">
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" name="email" className="input" required /></div>
        <button className="btn">Kirim tautan</button>
      </form>
    </>
  );
}
