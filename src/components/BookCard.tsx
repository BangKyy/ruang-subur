import Link from "next/link";
import { coverUrl, STATUS_BUKU } from "@/lib/format";

export type BookRow = {
  id: number;
  judul: string;
  penulis: string;
  kategori_kode: string;
  status: string;
  kode_rak: string | null;
  cover_path: string | null;
};

export function BookCard({ book }: { book: BookRow }) {
  const cover = coverUrl(book.cover_path);
  return (
    <Link href={`/katalog/${book.id}`} className="block rounded border border-ink/10 bg-white p-3 hover:shadow">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- sudah WebP ≤150 KB dari Storage
        <img src={cover} alt={`Sampul ${book.judul}`} loading="lazy" className="mb-2 aspect-[3/4] w-full rounded object-cover" />
      ) : (
        <div aria-hidden className="mb-2 flex aspect-[3/4] items-center justify-center rounded bg-ink/5 text-xs text-ink/50">
          {book.kategori_kode}
        </div>
      )}
      <p className="font-semibold leading-tight">{book.judul}</p>
      <p className="text-sm text-ink/70">{book.penulis}</p>
      <p className="mt-1 flex justify-between text-xs">
        <span className={book.status === "tersedia" ? "font-medium text-green-800" : "font-medium text-ink/70"}>
          {STATUS_BUKU[book.status]}
        </span>
        <span>{book.kode_rak ?? "—"}</span>
      </p>
    </Link>
  );
}
