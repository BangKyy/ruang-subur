import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Kunjungi" };

export default function Kunjungi() {
  return (
    <>
      <h1 className="text-3xl font-bold">Kunjungi Ruang Subur</h1>
      <dl className="mt-6 space-y-3">
        <div><dt className="font-semibold">Jam buka</dt><dd>Selasa–Sabtu, 10.00–20.00 WIB</dd></div>
        <div><dt className="font-semibold">Kapasitas</dt><dd>12 kursi. Reservasi dulu supaya pasti kebagian.</dd></div>
        {/* TODO: konfirmasi alamat asli (placeholder di desain). */}
        <div><dt className="font-semibold">Alamat</dt><dd>[Alamat akan diisi]</dd></div>
      </dl>
      <p className="mt-6"><Link className="btn" href="/reservasi">Pesan kursi</Link></p>
    </>
  );
}
