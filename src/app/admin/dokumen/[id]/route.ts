import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Foto KTP privat: hanya Admin, lewat tautan bertanda tangan berumur 60 detik, dan setiap akses dicatat.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getProfile();
  if (me?.role !== "admin") return new NextResponse("Tidak diizinkan", { status: 403 });

  const { id } = await params;
  const admin = createAdminClient();
  const { data: doc } = await admin.from("member_documents").select("path, user_id").eq("id", Number(id)).maybeSingle();
  if (!doc) return new NextResponse("Tidak ditemukan", { status: 404 });

  const { data } = await admin.storage.from("member-docs").createSignedUrl(doc.path, 60);
  if (!data) return new NextResponse("Berkas tidak tersedia", { status: 404 });

  await admin.from("activity_log").insert({ user_id: me.id, aksi: "lihat_dokumen", subjek: `user:${doc.user_id}` });
  return NextResponse.redirect(data.signedUrl);
}
