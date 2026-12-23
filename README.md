# Ruang Subur — Website Perpustakaan

Implementasi PRD v1 (Fase 1 / MVP): Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage) + Vercel.

Logika bisnis yang harus atomik (booking, kuota, kunci PIN kios, kapasitas kursi, kuota acara) ada di fungsi Postgres: `supabase/migrations/`. Next.js memanggilnya lewat RPC.

## Setup lokal

```bash
npm install
cp .env.example .env.local   # isi nilainya (lihat di bawah)
npm run dev
```

| Variabel | Dari mana |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API Keys (secret). **Rahasia**, hanya di server. Dipakai kios, unggah KTP/sampul, cron, aksi admin. |
| `RESEND_API_KEY`, `EMAIL_FROM` | resend.com. Kosong = email hanya dicetak ke log server. |
| `CRON_SECRET` | string acak; Vercel mengirimnya sebagai `Authorization: Bearer` ke `/api/cron/daily`. |
| `KIOSK_KEY` | opsional; kunci tablet kios (lihat Kios). |
| `NEXT_PUBLIC_SITE_URL` | URL publik situs (tautan di email, sitemap). |

## Yang harus diatur sekali di dashboard Supabase

1. **Auth → Email Templates** (Confirm signup dan Reset password): ubah tautan menjadi
   - Verifikasi: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/akun`
   - Reset: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`
2. **Auth → URL Configuration**: isi Site URL dan tambahkan URL produksi ke Redirect URLs.
3. **Auth → Providers → Email → Email OTP Expiration**: 86400 (24 jam, sesuai PRD F3.2).
4. **Auth → SMTP**: pasang SMTP sendiri (mis. Resend SMTP); SMTP bawaan Supabase dibatasi sangat rendah.
5. Admin pertama: daftar lewat `/daftar`, lalu di SQL Editor:
   ```sql
   update public.profiles set role = 'admin', status = 'active' where email = 'email-anda@example.com';
   ```

## Deploy ke Vercel

Import repo, isi semua env di atas, deploy. `vercel.json` menjadwalkan `/api/cron/daily` (pengingat tenggat/booking/acara, hapus foto KTP). Plan Hobby hanya mengizinkan cron harian, jadi booking kedaluwarsa dijaga **pg_cron di Supabase** (tiap 5 menit).

## Kios

Buka `https://situs/kios?key=<KIOSK_KEY>` sekali di tablet meja; kunci disimpan di browser tablet. Tanpa `KIOSK_KEY`, kios terbuka untuk siapa pun yang tahu URL-nya, jadi isi di produksi.

## Peta PRD → kode

| PRD | Lokasi |
| --- | --- |
| F1–F2 katalog, detail | `src/app/katalog`, fungsi `search_books`, view `book_listing` |
| F3 anggota | `src/app/actions/auth.ts`, `account.ts`, fungsi `admin_set_member_status`, `set_pin` |
| F4 booking | fungsi `book_booking`, `cancel_booking`, `expire_bookings` (pg_cron) |
| F5 kios | `src/app/kios`, fungsi `kiosk_login`, `kiosk_borrow`, `kiosk_return` |
| F6 reservasi | `src/app/reservasi`, fungsi `slot_availability`, `reserve_slot` |
| F7 agenda | `src/app/agenda`, fungsi `register_event` |
| F8 wishlist, pengingat | `src/app/api/cron/daily` |
| F9 admin | `src/app/admin` (anggota, buku + impor CSV + label QR, acara + CSV peserta, pinjaman, pengaturan, log) |

Hak akses: RLS aktif di semua tabel. Admin = semua; Kurator = Buku dan Acara; Anggota = data sendiri.

## Asumsi yang perlu dikonfirmasi tim

- Nama 7 kategori dipetakan dari kode di PRD (GD Desain Grafis, AP Seni, JP Filsafat, MC Marcom, IC Ilustrasi & Komik, MG Majalah, NV Novel).
- Booking 2 hari, pinjam 14 hari, maks 2 buku, slot 10–13 / 13–16 / 16–20, acara terbuka untuk non-anggota. Semua bisa diubah di `/admin/pengaturan`.
- Alamat di halaman Kunjungi dan teks Syarat masih placeholder.

## Belum ada (Fase 2 / P2)

Rak kurasi, perpanjangan, daftar tunggu acara, notifikasi wishlist, WhatsApp, laporan statistik.
