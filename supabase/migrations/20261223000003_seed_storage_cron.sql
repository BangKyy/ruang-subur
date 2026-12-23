-- Data awal, bucket storage, dan jadwal pg_cron.

-- Nama kategori dipetakan dari kode di PRD; konfirmasi dengan tim.
insert into public.categories (kode, nama, slug) values
  ('GD', 'Desain Grafis', 'desain-grafis'),
  ('AP', 'Seni', 'seni'),
  ('JP', 'Filsafat', 'filsafat'),
  ('MC', 'Marcom', 'marcom'),
  ('IC', 'Ilustrasi & Komik', 'ilustrasi-komik'),
  ('MG', 'Majalah', 'majalah'),
  ('NV', 'Novel', 'novel');

-- Selasa–Sabtu × 3 slot, kapasitas 12.
insert into public.time_slots (hari, jam_mulai, jam_selesai, kapasitas)
select d, s.mulai::time, s.selesai::time, 12
  from generate_series(2, 6) d,
       (values ('10:00', '13:00'), ('13:00', '16:00'), ('16:00', '20:00')) as s (mulai, selesai);

-- covers: publik (dibaca di halaman katalog); member-docs: privat, hanya service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers', 'covers', true, 524288, array['image/webp']),
  ('member-docs', 'member-docs', false, 2097152, array['image/jpeg', 'image/png']);

-- Booking lewat batas otomatis batal (pengganti cron per menit di hosting).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('expire-bookings', '*/5 * * * *', $$select public.expire_bookings()$$);
select cron.schedule('cleanup-kiosk', '17 * * * *',
  $$delete from public.kiosk_sessions where last_seen < now() - interval '1 hour';
    delete from public.pin_attempts where locked_until < now() - interval '1 day'$$);
