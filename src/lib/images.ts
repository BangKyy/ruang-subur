import "server-only";
import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";

/** Resize lebar maks 600px → WebP; turunkan kualitas sampai di bawah 150 KB. Mengembalikan path di bucket `covers`. */
export async function uploadCover(file: File): Promise<string> {
  const input = Buffer.from(await file.arrayBuffer());
  let quality = 80;
  let out: Buffer;
  do {
    out = await sharp(input).rotate().resize({ width: 600, withoutEnlargement: true }).webp({ quality }).toBuffer();
    quality -= 10;
  } while (out.length > 150 * 1024 && quality >= 30);

  const path = `${crypto.randomUUID()}.webp`;
  const { error } = await createAdminClient().storage.from("covers").upload(path, out, { contentType: "image/webp" });
  if (error) throw new Error(`Unggah gambar gagal: ${error.message}`);
  return path;
}
