import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { qrSvg } from "@/lib/qr";
import { PrintButton } from "@/components/PrintButton";

export default async function Label({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const supabase = await createClient();
  const { data: book } = await supabase.from("books").select("judul, book_copies(kode)").eq("id", Number(id)).maybeSingle<{ judul: string; book_copies: { kode: string }[] }>();
  if (!book) notFound();

  const labels = await Promise.all(book.book_copies.map(async (c) => ({ kode: c.kode, svg: await qrSvg(c.kode, 110) })));

  return (
    <>
      <div className="print:hidden"><PrintButton /></div>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {labels.map((l) => (
          <div key={l.kode} className="break-inside-avoid border border-dashed border-ink/40 p-2 text-center">
            <div className="mx-auto h-[110px] w-[110px]" dangerouslySetInnerHTML={{ __html: l.svg }} />
            <p className="font-bold">{l.kode}</p>
            <p className="text-[10px]">{book.judul.slice(0, 32)}</p>
          </div>
        ))}
      </div>
    </>
  );
}
