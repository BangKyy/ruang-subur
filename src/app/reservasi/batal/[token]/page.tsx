import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";

export const metadata: Metadata = { title: "Batalkan reservasi", robots: { index: false } };

// Konfirmasi lewat tombol (POST) agar pemindai tautan email tidak membatalkan otomatis.
export default async function Batal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  async function cancel() {
    "use server";
    const supabase = await createClient();
    const { data } = await supabase.rpc("cancel_reservation", { p_token: token });
    back("/reservasi", data ? { ok: "Reservasi dibatalkan." } : { err: "Reservasi tidak ditemukan atau sudah dibatalkan." });
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Batalkan reservasi?</h1>
      <form action={cancel} className="mt-6 flex gap-3">
        <button className="btn">Ya, batalkan</button>
        <Link className="btn-ghost" href="/">Tidak</Link>
      </form>
    </>
  );
}
