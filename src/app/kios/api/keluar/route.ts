import { NextResponse } from "next/server";
import { kioskAuthorized, kioskDb, KIOSK_COOKIE } from "@/lib/kiosk";

export async function POST(req: Request) {
  if (!kioskAuthorized(req)) return NextResponse.json({ ok: true });
  const token = req.headers.get("cookie")?.match(new RegExp(`${KIOSK_COOKIE}=([^;]+)`))?.[1];
  if (token) await kioskDb().rpc("kiosk_logout", { p_token: token });

  const res = NextResponse.json({ ok: true });
  res.cookies.delete({ name: KIOSK_COOKIE, path: "/kios" });
  return res;
}
