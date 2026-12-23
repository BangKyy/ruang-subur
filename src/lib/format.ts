const TZ = "Asia/Jakarta";

export const tanggalPanjang = (d: string | Date) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(d));

export const tanggalPendek = (d: string | Date) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", timeZone: TZ }).format(new Date(d));

export const jam = (d: string | Date) =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).format(new Date(d)).replace(".", ":");

export const tanggalJam = (d: string | Date) => `${tanggalPendek(d)}, ${jam(d)}`;

/** "10:00:00" → "10:00" */
export const jamSlot = (t: string) => t.slice(0, 5);

/** Tanggal (default: hari ini) menurut Asia/Jakarta, format YYYY-MM-DD. */
export const hariIni = (d: Date = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);

export const rupiah = (n: number) => (n ? `Rp ${n.toLocaleString("id-ID")}` : "Gratis");

export const STATUS_BUKU: Record<string, string> = {
  tersedia: "Tersedia",
  dipinjam: "Dipinjam",
  dibooking: "Dibooking",
  baca_di_tempat: "Baca di tempat",
};

export function coverUrl(path: string | null) {
  return path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/covers/${path}` : null;
}
