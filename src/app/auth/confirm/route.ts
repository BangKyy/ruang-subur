import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/flash";

// Tautan di email (verifikasi dan atur ulang sandi) mendarat di sini.
// Template email di Supabase: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/akun
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      const dest = type === "recovery" ? "/atur-ulang-sandi" : next;
      return NextResponse.redirect(new URL(`${dest}${dest.includes("?") ? "&" : "?"}ok=${encodeURIComponent(type === "recovery" ? "Silakan buat kata sandi baru." : "Email terverifikasi.")}`, request.url));
    }
  }
  return NextResponse.redirect(new URL("/masuk?err=" + encodeURIComponent("Tautan tidak valid atau sudah kedaluwarsa."), request.url));
}
