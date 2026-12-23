import { redirect } from "next/navigation";

/** Redirect membawa pesan lewat query (?ok= / ?err=) karena tanpa session flash. */
export function back(path: string, msg: { ok?: string; err?: string }): never {
  const sep = path.includes("?") ? "&" : "?";
  const q = new URLSearchParams();
  if (msg.ok) q.set("ok", msg.ok);
  if (msg.err) q.set("err", msg.err);
  redirect(`${path}${sep}${q.toString()}`);
}

/** Hanya izinkan path internal untuk ?next= agar tidak jadi open redirect. */
export function safeNext(next: string | null | undefined, fallback = "/akun") {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
