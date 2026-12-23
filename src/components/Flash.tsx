/** Pesan sukses/gagal dari query ?ok= / ?err= (lihat lib/flash.ts). */
export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  return err ? (
    <p role="alert" className="mb-4 rounded bg-red-100 px-4 py-2 text-red-900">{err}</p>
  ) : (
    <p role="status" className="mb-4 rounded bg-green-100 px-4 py-2 text-green-900">{ok}</p>
  );
}
