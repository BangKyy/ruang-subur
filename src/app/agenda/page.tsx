import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { tanggalPanjang, jam } from "@/lib/format";

export const metadata: Metadata = { title: "Agenda" };

type SP = Promise<{ arsip?: string; jenis?: string }>;

export default async function Agenda({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const archive = sp.arsip === "1";
  const supabase = await createClient();
  const now = new Date().toISOString();

  let q = supabase.from("events").select("judul, slug, jenis, mulai").limit(50);
  q = archive ? q.lt("mulai", now).order("mulai", { ascending: false }) : q.gte("mulai", now).order("mulai");
  if (sp.jenis) q = q.eq("jenis", sp.jenis);

  const [{ data: events }, { data: types }] = await Promise.all([q, supabase.from("events").select("jenis")]);
  const jenisList = [...new Set((types ?? []).map((t) => t.jenis))];
  const keep = archive ? "&arsip=1" : "";

  return (
    <>
      <h1 className="text-3xl font-bold">Agenda</h1>
      <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Filter agenda">
        <Link className="btn-ghost" href="/agenda">Mendatang</Link>
        <Link className="btn-ghost" href="/agenda?arsip=1">Arsip</Link>
        {jenisList.map((j) => <Link key={j} className="btn-ghost" href={`/agenda?jenis=${encodeURIComponent(j)}${keep}`}>{j}</Link>)}
      </nav>
      <ul className="mt-6 space-y-4">
        {events?.length ? events.map((e) => (
          <li key={e.slug} className="rounded border border-ink/10 bg-white p-4">
            <p className="text-sm text-ink/70">{e.jenis} · {tanggalPanjang(e.mulai)} · {jam(e.mulai)}</p>
            <Link className="text-xl font-semibold underline" href={`/agenda/${e.slug}`}>{e.judul}</Link>
          </li>
        )) : <li className="text-ink/70">{archive ? "Arsip masih kosong." : "Belum ada acara mendatang."}</li>}
      </ul>
    </>
  );
}
