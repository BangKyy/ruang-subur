import type { Metadata } from "next";

export const metadata: Metadata = { title: "Syarat keanggotaan" };

// Draf; konfirmasi biaya keanggotaan dan denda dengan tim (pertanyaan terbuka di PRD).
export default function Syarat() {
  return (
    <>
      <h1 className="text-3xl font-bold">Syarat keanggotaan</h1>
      <ul className="mt-6 list-disc space-y-2 pl-6">
        <li>Mendaftar dengan foto KTP atau kartu pelajar (JPG/PNG maks 2 MB); staf mengaktifkan akunmu di meja.</li>
        <li>Pinjam maksimal 2 buku (termasuk booking), tenggat 14 hari.</li>
        <li>Booking ditahan 2 hari; lewat batas otomatis batal.</li>
        <li>Foto identitas disimpan privat, hanya dilihat staf, dan dihapus 30 hari setelah akunmu aktif (UU No. 27/2022 tentang Pelindungan Data Pribadi).</li>
        <li>Buku berlabel &quot;baca di tempat&quot; tidak dapat dibawa pulang.</li>
      </ul>
    </>
  );
}
