import { NextResponse } from "next/server";
import { denied, kioskAuthorized, kioskDb, KIOSK_COOKIE, readCode } from "@/lib/kiosk";
import { sendMail } from "@/lib/mail";
import { tanggalPanjang } from "@/lib/format";

export async function POST(req: Request) {
  if (!kioskAuthorized(req)) return denied();
  const code = await readCode(req);
  const token = req.headers.get("cookie")?.match(new RegExp(`${KIOSK_COOKIE}=([^;]+)`))?.[1];
  if (!code) return NextResponse.json({ ok: false, message: "Kode buku kosong." }, { status: 422 });
  if (!token) return NextResponse.json({ ok: false, expired: true, message: "Sesi berakhir. Masuk lagi." }, { status: 401 });

  const { data, error } = await kioskDb().rpc("kiosk_borrow", { p_token: token, p_code: code });
  if (error) return NextResponse.json({ ok: false, message: "Terjadi kesalahan di server." }, { status: 500 });
  if (!data.ok) return NextResponse.json(data, { status: data.expired ? 401 : 422 });

  // Bukti pinjam ke email (F5.4); gagal kirim tidak membatalkan peminjaman.
  await sendMail({
    to: data.email,
    subject: "Bukti pinjam",
    lines: [`Halo ${data.nama}, kamu meminjam "${data.judul}" (${data.kode}).`, `Tenggat pengembalian: ${tanggalPanjang(data.due_at)}.`],
  });
  return NextResponse.json({ ok: true, message: data.message, quota: data.quota });
}
