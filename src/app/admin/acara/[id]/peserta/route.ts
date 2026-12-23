import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { csvCell } from "@/lib/csv";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getProfile();
  if (!me || (me.role !== "admin" && me.role !== "curator")) return new NextResponse("Tidak diizinkan", { status: 403 });

  const { id } = await params;
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("slug").eq("id", Number(id)).maybeSingle();
  if (!ev) return new NextResponse("Tidak ditemukan", { status: 404 });

  const { data } = await supabase.from("event_registrations").select("nama, email, status, created_at").eq("event_id", Number(id)).order("created_at");
  const lines = [["Nama", "Email", "Status", "Daftar pada"], ...(data ?? []).map((r) => [r.nama, r.email, r.status, r.created_at])];
  return new NextResponse("﻿" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="peserta-${ev.slug}.csv"` },
  });
}
