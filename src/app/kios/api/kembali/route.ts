import { NextResponse } from "next/server";
import { denied, kioskAuthorized, kioskDb, readCode } from "@/lib/kiosk";

// Pengembalian tidak butuh PIN; cukup scan buku (F5.5).
export async function POST(req: Request) {
  if (!kioskAuthorized(req)) return denied();
  const code = await readCode(req);
  if (!code) return NextResponse.json({ ok: false, message: "Kode buku kosong." }, { status: 422 });

  const { data, error } = await kioskDb().rpc("kiosk_return", { p_code: code });
  if (error) return NextResponse.json({ ok: false, message: "Terjadi kesalahan di server." }, { status: 500 });
  return NextResponse.json(data, { status: data.ok ? 200 : 422 });
}
