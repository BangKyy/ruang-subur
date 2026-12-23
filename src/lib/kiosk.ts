import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const KIOSK_COOKIE = "kios_token";

/** Jika KIOSK_KEY diisi, tablet harus mengirim header x-kiosk-key yang sama. */
export function kioskAuthorized(req: Request) {
  const key = process.env.KIOSK_KEY;
  return !key || req.headers.get("x-kiosk-key") === key;
}

export const denied = () => NextResponse.json({ ok: false, message: "Kios ini belum diizinkan. Buka dari tablet meja." }, { status: 403 });

export const kioskDb = () => createAdminClient();

export async function readCode(req: Request): Promise<string | null> {
  const body = await req.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  return code && code.length <= 30 ? code : null;
}
