import { NextResponse } from "next/server";
import { denied, kioskAuthorized, kioskDb, KIOSK_COOKIE } from "@/lib/kiosk";

export async function POST(req: Request) {
  if (!kioskAuthorized(req)) return denied();
  const body = await req.json().catch(() => null);
  const memberNo = String(body?.member_no ?? "").slice(0, 12);
  const pin = String(body?.pin ?? "");
  if (!memberNo || !/^\d{6}$/.test(pin)) return NextResponse.json({ ok: false, message: "Isi nomor anggota dan PIN 6 digit." }, { status: 422 });

  const { data, error } = await kioskDb().rpc("kiosk_login", { p_member_no: memberNo, p_pin: pin });
  if (error) return NextResponse.json({ ok: false, message: "Terjadi kesalahan di server." }, { status: 500 });
  if (!data.ok) return NextResponse.json({ ok: false, message: data.message }, { status: 422 });

  const res = NextResponse.json({ ok: true, nama: data.nama, quota: data.quota });
  res.cookies.set(KIOSK_COOKIE, data.token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/kios", maxAge: 3600 });
  return res;
}
