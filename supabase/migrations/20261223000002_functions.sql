-- Logika bisnis atomik. Kesalahan bisnis di fungsi anggota di-raise (pesan siap tampil);
-- fungsi kios mengembalikan jsonb {ok, message} karena percobaan PIN salah harus tersimpan.

create function public.active_count(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select ((select count(*) from bookings where user_id = p_user and status = 'active')
        + (select count(*) from loans where user_id = p_user and returned_at is null))::int
$$;
revoke all on function public.active_count(uuid) from public, anon, authenticated;
grant execute on function public.active_count(uuid) to service_role;

create function public.expire_bookings() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with ex as (
    update bookings set status = 'expired' where status = 'active' and expires_at < now() returning book_copy_id
  )
  update book_copies set status = 'available'
   where id in (select book_copy_id from ex) and status = 'booked';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.expire_bookings() from public, anon, authenticated;
grant execute on function public.expire_bookings() to service_role;

-- ===== Pencarian katalog =====
create function public.search_books(
  p_q text default null, p_kategori text default null, p_status text default null,
  p_bahasa text default null, p_urut text default null, p_limit int default 24, p_offset int default 0
) returns table (
  id bigint, judul text, penulis text, kategori text, kategori_kode text, status text,
  kode_rak text, cover_path text, total bigint
)
language sql stable set search_path = public as $$
  select l.id, l.judul, l.penulis, l.kategori, l.kategori_kode, l.status, l.kode_rak, l.cover_path, count(*) over ()
    from book_listing l
   where (nullif(trim(p_q), '') is null
          or l.fts @@ plainto_tsquery('simple', p_q)
          or l.judul ilike '%' || replace(replace(trim(p_q), '%', '\%'), '_', '\_') || '%'
          or l.penulis ilike '%' || replace(replace(trim(p_q), '%', '\%'), '_', '\_') || '%')
     and (nullif(p_kategori, '') is null or l.kategori_slug = p_kategori)
     and (nullif(p_bahasa, '') is null or l.bahasa = p_bahasa)
     and (nullif(p_status, '') is null or l.status = p_status
          or (p_status = 'dipinjam' and l.status = 'dibooking'))
   order by case when p_urut = 'judul' then l.judul end asc, l.created_at desc, l.id desc
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;
grant execute on function public.search_books(text, text, text, text, text, int, int) to anon, authenticated;

-- ===== Booking =====
create function public.book_booking(p_book bigint) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles;
  bk public.books;
  cp public.book_copies;
  b public.bookings;
begin
  if uid is null then raise exception 'Masuk dulu untuk booking.'; end if;
  perform public.expire_bookings();

  select * into prof from profiles where id = uid for update;
  if prof.status <> 'active' then raise exception 'Akunmu belum aktif. Booking hanya untuk anggota aktif.'; end if;

  select * into bk from books where id = p_book;
  if not found then raise exception 'Buku tidak ditemukan.'; end if;
  if bk.mode = 'baca_di_tempat' then raise exception 'Buku ini hanya bisa dibaca di tempat.'; end if;

  if public.active_count(uid) >= public.setting('max_active') then
    raise exception 'Batas booking + pinjaman aktif adalah % buku.', public.setting('max_active');
  end if;

  select * into cp from book_copies where book_id = p_book and status = 'available'
   order by id limit 1 for update skip locked;
  if not found then raise exception 'Buku ini sedang tidak tersedia.'; end if;

  update book_copies set status = 'booked' where id = cp.id;
  insert into bookings (user_id, book_copy_id, expires_at)
  values (uid, cp.id, now() + make_interval(days => public.setting('booking_hold_days')))
  returning * into b;
  return b;
end $$;
revoke all on function public.book_booking(bigint) from public, anon;
grant execute on function public.book_booking(bigint) to authenticated;

create function public.cancel_booking(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
declare cid bigint;
begin
  update bookings set status = 'cancelled'
   where id = p_booking and user_id = auth.uid() and status = 'active'
   returning book_copy_id into cid;
  if cid is not null then
    update book_copies set status = 'available' where id = cid and status = 'booked';
  end if;
end $$;
revoke all on function public.cancel_booking(bigint) from public, anon;
grant execute on function public.cancel_booking(bigint) to authenticated;

-- ===== Anggota =====
create function public.admin_set_member_status(p_user uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Tidak diizinkan.'; end if;
  if p_status not in ('pending', 'active', 'frozen') then raise exception 'Status tidak valid.'; end if;

  if p_status = 'active' then
    update profiles
       set status = 'active',
           member_no = coalesce(member_no, 'RS-' || lpad(nextval('public.member_no_seq')::text, 4, '0')),
           activated_at = coalesce(activated_at, now()),
           rejection_reason = null
     where id = p_user;
    update member_documents
       set verified_by = auth.uid(), verified_at = now(),
           delete_after = now() + make_interval(days => public.setting('ktp_retention_days'))
     where user_id = p_user and verified_at is null;
  else
    update profiles set status = p_status, rejection_reason = p_reason where id = p_user;
  end if;

  insert into activity_log (user_id, aksi, subjek, detail)
  values (auth.uid(), 'anggota_' || p_status, 'user:' || p_user, jsonb_build_object('alasan', p_reason));
end $$;
revoke all on function public.admin_set_member_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_member_status(uuid, text, text) to authenticated;

create function public.set_pin(p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pin !~ '^[0-9]{6}$' then raise exception 'PIN harus 6 digit angka.'; end if;
  update profiles set pin_hash = crypt(p_pin, gen_salt('bf')) where id = auth.uid() and status = 'active';
  if not found then raise exception 'Hanya anggota aktif yang bisa membuat PIN.'; end if;
end $$;
revoke all on function public.set_pin(text) from public, anon;
grant execute on function public.set_pin(text) to authenticated;

-- ===== Kios (hanya service role) =====
create function public.kiosk_login(p_member_no text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  m text := upper(trim(p_member_no));
  pa public.pin_attempts;
  prof public.profiles;
  att int;
  maxa int := public.setting('pin_max_attempts');
  lockm int := public.setting('pin_lock_minutes');
  tok text;
begin
  select * into pa from pin_attempts where member_no = m;
  if found and pa.locked_until is not null then
    if pa.locked_until > now() then
      return jsonb_build_object('ok', false, 'message',
        'Kios terkunci untuk anggota ini sampai ' || to_char(pa.locked_until at time zone 'Asia/Jakarta', 'HH24:MI') || '.');
    end if;
    update pin_attempts set attempts = 0, locked_until = null where member_no = m;
  end if;

  select * into prof from profiles where member_no = m;
  if not found or prof.pin_hash is null or prof.pin_hash <> crypt(p_pin, prof.pin_hash) then
    insert into pin_attempts (member_no, attempts) values (m, 1)
    on conflict (member_no) do update set attempts = pin_attempts.attempts + 1
    returning attempts into att;
    if att >= maxa then
      update pin_attempts set locked_until = now() + make_interval(mins => lockm), attempts = 0 where member_no = m;
      return jsonb_build_object('ok', false, 'message', 'PIN salah ' || maxa || ' kali. Kios terkunci ' || lockm || ' menit.');
    end if;
    return jsonb_build_object('ok', false, 'message', 'Nomor anggota atau PIN salah.');
  end if;

  delete from pin_attempts where member_no = m;
  if prof.status <> 'active' then
    return jsonb_build_object('ok', false, 'message', 'Akunmu belum aktif atau dibekukan. Hubungi staf.');
  end if;

  delete from kiosk_sessions where user_id = prof.id or last_seen < now() - interval '1 hour';
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into kiosk_sessions (token, user_id) values (tok, prof.id);

  return jsonb_build_object('ok', true, 'token', tok, 'nama', prof.nama,
    'quota', public.setting('max_active') - public.active_count(prof.id));
end $$;
revoke all on function public.kiosk_login(text, text) from public, anon, authenticated;
grant execute on function public.kiosk_login(text, text) to service_role;

create function public.kiosk_borrow(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.kiosk_sessions;
  prof public.profiles;
  cp public.book_copies;
  bk public.books;
  own_booking bigint;
  other_booking bigint;
  due timestamptz;
  quota int;
begin
  perform public.expire_bookings();

  select * into s from kiosk_sessions where token = p_token for update;
  if not found or s.last_seen < now() - make_interval(secs => public.setting('kiosk_idle_seconds')) then
    delete from kiosk_sessions where token = p_token;
    return jsonb_build_object('ok', false, 'expired', true, 'message', 'Sesi berakhir. Masuk lagi.');
  end if;
  update kiosk_sessions set last_seen = now() where token = p_token;

  select * into prof from profiles where id = s.user_id;
  select * into cp from book_copies where kode = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'message', 'Kode buku tidak ditemukan.'); end if;
  select * into bk from books where id = cp.book_id;

  if bk.mode = 'baca_di_tempat' then
    return jsonb_build_object('ok', false, 'message', 'Buku ini hanya untuk dibaca di tempat.');
  end if;
  if cp.status in ('loaned', 'lost') then
    return jsonb_build_object('ok', false, 'message', 'Buku ini sedang dipinjam atau tidak tersedia.');
  end if;

  if cp.status = 'booked' then
    select id into own_booking from bookings where book_copy_id = cp.id and status = 'active' and user_id = prof.id;
    select id into other_booking from bookings where book_copy_id = cp.id and status = 'active' and user_id <> prof.id;
    if own_booking is null and other_booking is not null then
      return jsonb_build_object('ok', false, 'message', 'Buku ini sedang dibooking anggota lain.');
    end if;
  end if;

  -- Booking milik sendiri sudah terhitung di kuota; jangan dihitung dua kali.
  if public.active_count(prof.id) - (case when own_booking is not null then 1 else 0 end) >= public.setting('max_active') then
    return jsonb_build_object('ok', false, 'message', 'Kuota pinjam penuh (maks ' || public.setting('max_active') || ' buku).');
  end if;

  if own_booking is not null then update bookings set status = 'picked' where id = own_booking; end if;
  update book_copies set status = 'loaned' where id = cp.id;

  -- Tenggat: akhir hari ke-N, waktu Jakarta.
  due := (((now() at time zone 'Asia/Jakarta')::date + public.setting('loan_days') + 1)::timestamp at time zone 'Asia/Jakarta') - interval '1 second';
  insert into loans (user_id, book_copy_id, due_at, channel) values (prof.id, cp.id, due, 'kiosk');
  quota := public.setting('max_active') - public.active_count(prof.id);

  return jsonb_build_object('ok', true, 'quota', quota, 'judul', bk.judul, 'kode', cp.kode, 'due_at', due,
    'email', prof.email, 'nama', prof.nama,
    'message', 'Dipinjam: ' || bk.judul || '. Tenggat ' || to_char(due at time zone 'Asia/Jakarta', 'DD-MM-YYYY') || '.');
end $$;
revoke all on function public.kiosk_borrow(text, text) from public, anon, authenticated;
grant execute on function public.kiosk_borrow(text, text) to service_role;

create function public.kiosk_return(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cp public.book_copies; bk public.books; lid bigint;
begin
  select * into cp from book_copies where kode = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'message', 'Kode buku tidak ditemukan.'); end if;
  select id into lid from loans where book_copy_id = cp.id and returned_at is null;
  if lid is null then return jsonb_build_object('ok', false, 'message', 'Buku ini tidak tercatat sedang dipinjam.'); end if;

  update loans set returned_at = now() where id = lid;
  update book_copies set status = 'available' where id = cp.id;
  select * into bk from books where id = cp.book_id;
  return jsonb_build_object('ok', true, 'message', 'Dikembalikan: ' || bk.judul || '. Terima kasih!');
end $$;
revoke all on function public.kiosk_return(text) from public, anon, authenticated;
grant execute on function public.kiosk_return(text) to service_role;

create function public.kiosk_logout(p_token text) returns void
language sql security definer set search_path = public as $$ delete from kiosk_sessions where token = p_token $$;
revoke all on function public.kiosk_logout(text) from public, anon, authenticated;
grant execute on function public.kiosk_logout(text) to service_role;

-- ===== Reservasi kunjungan =====
create function public.slot_availability(p_tanggal date) returns table (slot_id bigint, jam_mulai time, jam_selesai time, sisa int)
language sql stable security definer set search_path = public as $$
  select s.id, s.jam_mulai, s.jam_selesai,
         greatest(0, s.kapasitas - coalesce((select sum(r.jumlah_orang)::int from reservations r
           where r.time_slot_id = s.id and r.tanggal = p_tanggal and r.status = 'confirmed'), 0))
    from time_slots s
   where s.aktif and s.hari = extract(isodow from p_tanggal)
     and not exists (select 1 from closed_dates c where c.tanggal = p_tanggal)
   order by s.jam_mulai
$$;
grant execute on function public.slot_availability(date) to anon, authenticated;

create function public.reserve_slot(p_tanggal date, p_slot bigint, p_jumlah int, p_nama text, p_email text)
returns public.reservations
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sl public.time_slots;
  prof public.profiles;
  nm text := trim(p_nama);
  em text := lower(trim(p_email));
  sisa int;
  r public.reservations;
begin
  if uid is not null then
    select * into prof from profiles where id = uid;
    nm := prof.nama; em := lower(prof.email);
  end if;
  if coalesce(nm, '') = '' or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Nama dan email wajib diisi dengan benar.'; end if;
  if p_jumlah < 1 or p_jumlah > 12 then raise exception 'Jumlah orang tidak valid.'; end if;
  if p_tanggal < (now() at time zone 'Asia/Jakarta')::date then raise exception 'Tanggal sudah lewat.'; end if;

  select * into sl from time_slots where id = p_slot and aktif for update;
  if not found or sl.hari <> extract(isodow from p_tanggal)
     or exists (select 1 from closed_dates where tanggal = p_tanggal) then
    raise exception 'Ruang Subur tutup pada tanggal/slot itu.';
  end if;

  select sl.kapasitas - coalesce(sum(jumlah_orang), 0) into sisa from reservations
   where time_slot_id = p_slot and tanggal = p_tanggal and status = 'confirmed';
  if sisa < p_jumlah then raise exception 'Sisa kursi di slot ini tidak cukup (sisa %).', greatest(sisa, 0); end if;

  insert into reservations (user_id, nama, email, tanggal, time_slot_id, jumlah_orang)
  values (uid, nm, em, p_tanggal, p_slot, p_jumlah) returning * into r;
  return r;
end $$;
grant execute on function public.reserve_slot(date, bigint, int, text, text) to anon, authenticated;

create function public.cancel_reservation(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update reservations set status = 'cancelled' where cancel_token = p_token and status = 'confirmed';
  return found;
end $$;
grant execute on function public.cancel_reservation(uuid) to anon, authenticated;

-- ===== Acara =====
create function public.register_event(p_slug text, p_nama text, p_email text) returns public.event_registrations
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  ev public.events;
  prof public.profiles;
  nm text := trim(p_nama);
  em text := lower(trim(p_email));
  reg public.event_registrations;
begin
  if uid is not null then
    select * into prof from profiles where id = uid;
    nm := prof.nama; em := lower(prof.email);
  end if;
  if coalesce(nm, '') = '' or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Nama dan email wajib diisi dengan benar.'; end if;

  select * into ev from events where slug = p_slug for update;
  if not found then raise exception 'Acara tidak ditemukan.'; end if;
  if ev.mulai < now() then raise exception 'Acara ini sudah lewat.'; end if;
  if exists (select 1 from event_registrations where event_id = ev.id and lower(email) = em and status = 'registered') then
    raise exception 'Email ini sudah terdaftar di acara ini.';
  end if;
  if ev.terdaftar >= ev.kuota then raise exception 'Kuota acara sudah penuh.'; end if;

  insert into event_registrations (event_id, user_id, nama, email) values (ev.id, uid, nm, em) returning * into reg;
  return reg;
end $$;
grant execute on function public.register_event(text, text, text) to anon, authenticated;
