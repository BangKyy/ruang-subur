-- Ruang Subur: skema inti, RLS, dan pengaturan.

create extension if not exists pg_trgm with schema extensions;

-- Pengaturan yang bisa diubah admin; dibaca oleh fungsi lewat setting('kunci').
create table public.settings (key text primary key, value int not null);
insert into public.settings values
  ('loan_days', 14), ('max_active', 2), ('booking_hold_days', 2),
  ('pin_max_attempts', 5), ('pin_lock_minutes', 15), ('kiosk_idle_seconds', 60),
  ('ktp_retention_days', 30);

create function public.setting(k text) returns int
language sql stable set search_path = public as $$ select value from public.settings where key = k $$;

create sequence public.member_no_seq;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nama text not null,
  email text not null,
  hp text,
  member_no text unique,
  status text not null default 'pending' check (status in ('pending', 'active', 'frozen')),
  role text not null default 'member' check (role in ('member', 'curator', 'admin')),
  pin_hash text,
  activated_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nama, email, hp)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nama', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'hp'
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('admin', 'curator'))
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
$$;

create table public.member_documents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  path text not null,
  jenis text not null default 'KTP' check (jenis in ('KTP', 'kartu pelajar')),
  verified_by uuid references public.profiles on delete set null,
  verified_at timestamptz,
  delete_after timestamptz,
  created_at timestamptz not null default now()
);
create index on public.member_documents (user_id);
create index on public.member_documents (verified_by);
create index on public.member_documents (delete_after) where delete_after is not null;

create table public.categories (
  id bigint generated always as identity primary key,
  nama text not null,
  slug text not null unique,
  kode text not null unique
);

create table public.books (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.categories,
  judul text not null,
  penulis text not null,
  penerbit text,
  tahun smallint,
  halaman int,
  bahasa text not null default 'Indonesia',
  isbn text,
  sinopsis text,
  catatan_kurator text,
  mode text not null default 'pinjam' check (mode in ('pinjam', 'baca_di_tempat')),
  created_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(judul, '') || ' ' || coalesce(penulis, '') || ' ' || coalesce(sinopsis, ''))
  ) stored
);
create index on public.books (category_id);
create index on public.books (bahasa);
create index on public.books (created_at desc);
create index books_fts_idx on public.books using gin (fts);
create index books_judul_trgm on public.books using gin (judul extensions.gin_trgm_ops);
create index books_penulis_trgm on public.books using gin (penulis extensions.gin_trgm_ops);

create table public.book_images (
  id bigint generated always as identity primary key,
  book_id bigint not null references public.books on delete cascade,
  path text not null,
  jenis text not null default 'sampul' check (jenis in ('sampul', 'daftar isi', 'contoh')),
  urutan smallint not null default 0
);
create index on public.book_images (book_id, urutan);

create table public.book_copies (
  id bigint generated always as identity primary key,
  book_id bigint not null references public.books on delete cascade,
  kode text not null unique,
  lokasi_rak text,
  status text not null default 'available' check (status in ('available', 'booked', 'loaned', 'lost')),
  created_at timestamptz not null default now()
);
create index on public.book_copies (book_id, status);

create table public.time_slots (
  id bigint generated always as identity primary key,
  hari smallint not null check (hari between 1 and 7), -- ISO: 1 = Senin
  jam_mulai time not null,
  jam_selesai time not null,
  kapasitas int not null default 12,
  aktif boolean not null default true
);

create table public.closed_dates (
  tanggal date primary key,
  alasan text
);

create table public.reservations (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete set null,
  nama text not null,
  email text not null,
  tanggal date not null,
  time_slot_id bigint not null references public.time_slots,
  jumlah_orang smallint not null check (jumlah_orang between 1 and 12),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  cancel_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create index on public.reservations (tanggal, time_slot_id) where status = 'confirmed';
create index on public.reservations (user_id);
create index on public.reservations (time_slot_id);

create table public.bookings (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  book_copy_id bigint not null references public.book_copies,
  reservation_id bigint references public.reservations on delete set null,
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'picked', 'cancelled', 'expired')),
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.bookings (user_id);
create index on public.bookings (reservation_id);
create index on public.bookings (status, expires_at);
create unique index bookings_one_active_per_copy on public.bookings (book_copy_id) where status = 'active';

create table public.loans (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  book_copy_id bigint not null references public.book_copies,
  borrowed_at timestamptz not null default now(),
  due_at timestamptz not null,
  returned_at timestamptz,
  reminded_h2_at timestamptz,
  reminded_h0_at timestamptz,
  reminded_late_at timestamptz,
  channel text not null default 'kiosk' check (channel in ('kiosk', 'admin'))
);
create index on public.loans (user_id) where returned_at is null;
create index on public.loans (due_at) where returned_at is null;
create unique index loans_one_open_per_copy on public.loans (book_copy_id) where returned_at is null;

create table public.events (
  id bigint generated always as identity primary key,
  judul text not null,
  slug text not null unique,
  jenis text not null default 'diskusi',
  penyelenggara text,
  mulai timestamptz not null,
  selesai timestamptz,
  kuota int not null default 20 check (kuota >= 0),
  biaya int not null default 0,
  deskripsi text,
  perlu_dibawa text,
  terdaftar int not null default 0, -- dijaga trigger di event_registrations
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.events (mulai);

create table public.event_registrations (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events on delete cascade,
  user_id uuid references public.profiles on delete set null,
  nama text not null,
  email text not null,
  status text not null default 'registered' check (status in ('registered', 'cancelled')),
  created_at timestamptz not null default now()
);
create index on public.event_registrations (user_id);
create unique index event_registrations_unique_email on public.event_registrations (event_id, lower(email)) where status = 'registered';

create function public.sync_event_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare eid bigint := coalesce(new.event_id, old.event_id);
begin
  update public.events
     set terdaftar = (select count(*) from public.event_registrations where event_id = eid and status = 'registered')
   where id = eid;
  return null;
end $$;
create trigger event_registrations_count after insert or update or delete on public.event_registrations
  for each row execute function public.sync_event_count();

create table public.wishlists (
  user_id uuid not null references public.profiles on delete cascade,
  book_id bigint not null references public.books on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, book_id)
);
create index on public.wishlists (book_id);

create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete set null,
  aksi text not null,
  subjek text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_log (user_id);
create index on public.activity_log (created_at desc);

-- Hanya diakses service role (kios).
create table public.kiosk_sessions (
  token text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  last_seen timestamptz not null default now()
);
create index on public.kiosk_sessions (user_id);

create table public.pin_attempts (
  member_no text primary key,
  attempts int not null default 0,
  locked_until timestamptz
);

-- Tampilan katalog dengan status dihitung dari data eksemplar.
create view public.book_listing with (security_invoker = true) as
select
  b.id, b.category_id, b.judul, b.penulis, b.penerbit, b.tahun, b.halaman, b.bahasa, b.isbn,
  b.sinopsis, b.catatan_kurator, b.mode, b.created_at, b.fts,
  c.nama as kategori, c.slug as kategori_slug, c.kode as kategori_kode,
  case
    when b.mode = 'baca_di_tempat' then 'baca_di_tempat'
    when exists (select 1 from public.book_copies x where x.book_id = b.id and x.status = 'available') then 'tersedia'
    when exists (select 1 from public.book_copies x where x.book_id = b.id and x.status = 'booked') then 'dibooking'
    else 'dipinjam'
  end as status,
  (select x.kode from public.book_copies x where x.book_id = b.id order by x.id limit 1) as kode_rak,
  (select i.path from public.book_images i where i.book_id = b.id order by (i.jenis = 'sampul') desc, i.urutan limit 1) as cover_path
from public.books b
join public.categories c on c.id = b.category_id;

-- ===== RLS =====
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.member_documents enable row level security;
alter table public.categories enable row level security;
alter table public.books enable row level security;
alter table public.book_images enable row level security;
alter table public.book_copies enable row level security;
alter table public.time_slots enable row level security;
alter table public.closed_dates enable row level security;
alter table public.reservations enable row level security;
alter table public.bookings enable row level security;
alter table public.loans enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.wishlists enable row level security;
alter table public.activity_log enable row level security;
alter table public.kiosk_sessions enable row level security;
alter table public.pin_attempts enable row level security;

-- Koleksi dan acara: publik membaca; Admin dan Kurator menulis.
do $$
declare t text;
begin
  foreach t in array array['categories', 'books', 'book_images', 'book_copies', 'events'] loop
    execute format('create policy "baca %1$s" on public.%1$I for select using (true)', t);
    execute format('create policy "staf tambah %1$s" on public.%1$I for insert to authenticated with check (public.is_staff())', t);
    execute format('create policy "staf ubah %1$s" on public.%1$I for update to authenticated using (public.is_staff()) with check (public.is_staff())', t);
    execute format('create policy "staf hapus %1$s" on public.%1$I for delete to authenticated using (public.is_staff())', t);
  end loop;

  -- Pengaturan operasional: publik membaca, hanya Admin menulis.
  foreach t in array array['settings', 'time_slots', 'closed_dates'] loop
    execute format('create policy "baca %1$s" on public.%1$I for select using (true)', t);
    execute format('create policy "admin tambah %1$s" on public.%1$I for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy "admin ubah %1$s" on public.%1$I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy "admin hapus %1$s" on public.%1$I for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;

create policy "profil sendiri atau admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy "ubah profil sendiri" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Anggota hanya boleh mengubah nama dan HP; status, peran, PIN lewat fungsi.
revoke update on public.profiles from authenticated, anon;
grant update (nama, hp) on public.profiles to authenticated;

create policy "dokumen admin" on public.member_documents for select to authenticated using (public.is_admin());
create policy "log admin" on public.activity_log for select to authenticated using (public.is_admin());

create policy "booking sendiri" on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "pinjaman sendiri" on public.loans for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "reservasi sendiri" on public.reservations for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "pendaftaran acara" on public.event_registrations for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());
create policy "wishlist sendiri" on public.wishlists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Tulis ke booking/pinjaman/reservasi/pendaftaran hanya lewat fungsi; cabut hak tulis langsung.
revoke insert, update, delete on all tables in schema public from anon;
revoke insert, update, delete on public.member_documents, public.activity_log, public.bookings, public.loans,
  public.reservations, public.event_registrations, public.kiosk_sessions, public.pin_attempts from authenticated;
