"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";

type Mode = "home" | "login" | "borrow" | "return";
type Reply = { ok: boolean; message?: string; nama?: string; quota?: number; expired?: boolean };

export function KioskClient({ idleSeconds }: { idleSeconds: number }) {
  const [mode, setMode] = useState<Mode>("home");
  const [memberNo, setMemberNo] = useState("");
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [nama, setNama] = useState("");
  const [quota, setQuota] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  const scanner = useRef<Html5Qrcode | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef({ code: "", at: 0 });
  const modeRef = useRef<Mode>("home");
  useEffect(() => { modeRef.current = mode; }, [mode]);

  // Kunci tablet: ?key=… disimpan sekali, lalu dikirim di tiap request.
  useEffect(() => {
    const k = new URLSearchParams(location.search).get("key");
    if (k) {
      localStorage.setItem("kios_key", k);
      history.replaceState(null, "", "/kios");
    }
  }, []);

  const post = useCallback(async (path: string, body?: object): Promise<Reply> => {
    setBusy(true);
    try {
      const res = await fetch(`/kios/api/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-kiosk-key": localStorage.getItem("kios_key") ?? "" },
        body: JSON.stringify(body ?? {}),
      });
      setOffline(false);
      return (await res.json().catch(() => ({ ok: false, message: `Terjadi kesalahan (${res.status}).` }))) as Reply;
    } catch {
      setOffline(true);
      return { ok: false, message: "Tidak ada koneksi." };
    } finally {
      setBusy(false);
    }
  }, []);

  const stopScan = useCallback(async () => {
    const s = scanner.current;
    scanner.current = null;
    if (s) await s.stop().catch(() => {});
  }, []);

  const reset = useCallback(async () => {
    await stopScan();
    if (modeRef.current === "borrow") await post("keluar");
    setMode("home"); setMemberNo(""); setPin(""); setCode(""); setNama(""); setMsg(null);
  }, [post, stopScan]);

  // Keluar otomatis setelah N detik tanpa aktivitas (F5.7).
  const touch = useCallback(() => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(reset, idleSeconds * 1000);
  }, [idleSeconds, reset]);

  useEffect(() => {
    touch();
    const on = () => touch();
    const off = () => setOffline(true);
    const online = () => setOffline(false);
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", on);
    window.addEventListener("offline", off);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("online", online);
      if (idle.current) clearTimeout(idle.current);
    };
  }, [touch]);

  const send = useCallback(async (kind: "pinjam" | "kembali", value: string) => {
    const c = value.trim();
    if (!c) return;
    const d = await post(kind, { code: c });
    if (d.expired) { await reset(); setMsg({ ok: false, text: d.message ?? "Sesi berakhir." }); return; }
    setMsg({ ok: d.ok, text: d.message ?? "" });
    if (d.ok && d.quota !== undefined) setQuota(d.quota);
    setCode("");
  }, [post, reset]);

  // Kamera: mulai saat masuk mode pinjam/kembali.
  useEffect(() => {
    if (mode !== "borrow" && mode !== "return") return;
    let cancelled = false;
    (async () => {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled) return;
      const s = new Html5Qrcode(mode === "return" ? "reader-return" : "reader-borrow");
      scanner.current = s;
      s.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (text) => {
        // Cegah pemindaian ganda kode yang sama dalam 4 detik.
        if (text === last.current.code && Date.now() - last.current.at < 4000) return;
        last.current = { code: text, at: Date.now() };
        send(mode === "return" ? "kembali" : "pinjam", text);
      }, () => {}).catch(() => setMsg({ ok: false, text: "Kamera tidak bisa dibuka. Ketik kode buku." }));
    })();
    return () => { cancelled = true; stopScan(); };
  }, [mode, send, stopScan]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const d = await post("masuk", { member_no: memberNo, pin });
    setPin("");
    if (!d.ok) return setMsg({ ok: false, text: d.message ?? "Gagal masuk." });
    setNama(d.nama ?? ""); setQuota(d.quota ?? 0); setMsg(null); setMode("borrow");
  }

  return (
    <div className="mx-auto max-w-2xl select-none text-xl">
      <h1 className="text-3xl font-bold text-brick">Kios Ruang Subur</h1>

      {offline && <p role="alert" className="mt-4 rounded bg-red-100 p-4 text-red-900">Kios sedang offline. Minta bantuan staf di meja.</p>}
      {msg && <p role="status" className={`mt-4 rounded p-4 ${msg.ok ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>{msg.text}</p>}

      {mode === "home" && (
        <div className="mt-8 grid gap-4">
          <button className="btn py-6 text-2xl" onClick={() => { setMsg(null); setMode("login"); }}>Pinjam buku</button>
          <button className="btn-ghost py-6 text-2xl" onClick={() => { setMsg(null); setMode("return"); }}>Kembalikan buku</button>
        </div>
      )}

      {mode === "login" && (
        <form onSubmit={login} className="mt-8 space-y-4">
          <div><label className="label" htmlFor="no">Nomor anggota (mis. RS-0001)</label><input id="no" value={memberNo} onChange={(e) => setMemberNo(e.target.value)} className="input text-2xl" autoComplete="off" /></div>
          <div><label className="label" htmlFor="pin">PIN</label><input id="pin" value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" maxLength={6} className="input text-2xl" autoComplete="off" /></div>
          <div className="flex gap-3"><button className="btn" disabled={busy}>Masuk</button><button type="button" className="btn-ghost" onClick={reset}>Batal</button></div>
        </form>
      )}

      {(mode === "borrow" || mode === "return") && (
        <div className="mt-8 space-y-4">
          {mode === "borrow" && <p>Halo, <strong>{nama}</strong>. Sisa kuota: <strong>{quota}</strong> buku.</p>}
          <div id={mode === "return" ? "reader-return" : "reader-borrow"} className="w-full" />
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(mode === "return" ? "kembali" : "pinjam", code); }}>
            <input value={code} onChange={(e) => setCode(e.target.value)} className="input" placeholder="Atau ketik kode buku (GD-001)" autoComplete="off" aria-label="Kode buku" />
            <button className="btn" disabled={busy}>OK</button>
          </form>
          <button className="btn-ghost" onClick={reset}>Selesai</button>
        </div>
      )}
    </div>
  );
}
