"use server";

import { createClient } from "@/lib/supabase/server";
import { back } from "@/lib/flash";
import { sendMail } from "@/lib/mail";
import { jamSlot, tanggalJam, tanggalPanjang } from "@/lib/format";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

type Reservation = { id: number; cancel_token: string; nama: string; email: string; tanggal: string; time_slot_id: number; jumlah_orang: number };

export async function reserve(formData: FormData) {
  const tanggal = str(formData, "tanggal");
  const slot = Number(formData.get("time_slot_id"));
  const jumlah = Number(formData.get("jumlah_orang"));
  const page = `/reservasi?tanggal=${tanggal}`;
  if (!slot) back(page, { err: "Pilih slot jam dulu." });

  const supabase = await createClient();
  const { data: r, error } = await supabase
    .rpc("reserve_slot", { p_tanggal: tanggal, p_slot: slot, p_jumlah: jumlah, p_nama: str(formData, "nama"), p_email: str(formData, "email") })
    .single<Reservation>();
  if (error) back(page, { err: error.message });

  const { data: s } = await supabase.from("time_slots").select("jam_mulai, jam_selesai").eq("id", slot).single();
  await sendMail({
    to: r!.email,
    subject: "Reservasi kunjungan",
    lines: [
      `Halo ${r!.nama}, kursimu sudah dipesan untuk ${r!.jumlah_orang} orang.`,
      `${tanggalPanjang(`${tanggal}T00:00:00+07:00`)} · ${s ? `${jamSlot(s.jam_mulai)}–${jamSlot(s.jam_selesai)}` : ""} WIB.`,
    ],
    action: { url: `${site()}/reservasi/batal/${r!.cancel_token}`, label: "Batalkan reservasi" },
    attachments: s ? [{ filename: "kunjungan-ruang-subur.ics", content: Buffer.from(ics(r!, tanggal, s.jam_mulai, s.jam_selesai)).toString("base64") }] : undefined,
  });
  back(page, { ok: "Reservasi berhasil. Konfirmasi dan file kalender dikirim ke emailmu." });
}

/** Jam Jakarta (UTC+7, tanpa DST) → UTC untuk .ics */
function ics(r: Reservation, tanggal: string, mulai: string, selesai: string) {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const at = (t: string) => fmt(new Date(`${tanggal}T${t}+07:00`));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ruang Subur//ID", "BEGIN:VEVENT",
    `UID:reservasi-${r.id}@ruangsubur`, `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${at(mulai)}`, `DTEND:${at(selesai)}`, "SUMMARY:Kunjungan Ruang Subur", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export async function registerEvent(formData: FormData) {
  const slug = str(formData, "slug");
  const supabase = await createClient();

  const { data: reg, error } = await supabase
    .rpc("register_event", { p_slug: slug, p_nama: str(formData, "nama"), p_email: str(formData, "email") })
    .single<{ nama: string; email: string }>();
  if (error) back(`/agenda/${slug}`, { err: error.message });

  const { data: ev } = await supabase.from("events").select("judul, mulai").eq("slug", slug).single();
  await sendMail({
    to: reg!.email,
    subject: "Pendaftaran acara",
    lines: [`Halo ${reg!.nama}, kamu terdaftar di "${ev?.judul}".`, ev ? `${tanggalJam(ev.mulai)} WIB.` : ""].filter(Boolean),
  });
  back(`/agenda/${slug}`, { ok: "Pendaftaran berhasil. Cek emailmu." });
}
