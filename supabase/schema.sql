-- Safe to re-run. It ERASES existing listings and claims.
drop table if exists claims, listings cascade;
drop function if exists claim_food, cancel_claim, collect_food, feed, impact;

create table listings (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  title text not null check (char_length(title) between 2 and 80),
  servings int not null check (servings between 1 and 500),
  address text not null check (char_length(address) between 5 and 200),
  food_type text not null check (food_type in ('Veg','Non-veg')),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  lat double precision not null,
  lng double precision not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table claims (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings on delete cascade,
  user_id uuid not null default auth.uid(),
  name text not null,
  status text not null check (status in ('confirmed','waitlist')),
  created_at timestamptz not null default clock_timestamp(),
  code text not null default lpad(floor(random() * 10000)::text, 4, '0'),
  collected boolean not null default false,
  unique (listing_id, user_id)
);
alter table listings enable row level security;
alter table claims enable row level security;
create policy "post own" on listings for insert to authenticated with check (owner = auth.uid());
create policy "read own" on listings for select to authenticated using (owner = auth.uid());
create policy "delete own" on listings for delete to authenticated using (owner = auth.uid());
grant select, insert, delete on listings to authenticated;

create function claim_food(p_listing uuid) returns text
language plpgsql security definer set search_path = public as $$
declare l listings; taken int; result text;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  select * into l from listings where id = p_listing for update;
  if l.id is null or l.expires_at < now() then raise exception 'This food is no longer available'; end if;
  if l.owner = auth.uid() then raise exception 'You posted this food'; end if;
  select count(*) into taken from claims where listing_id = p_listing and status = 'confirmed';
  result := case when taken < l.servings then 'confirmed' else 'waitlist' end;
  insert into claims (listing_id, name, status)
    values (p_listing, coalesce(auth.jwt()->'user_metadata'->>'name', 'Someone'), result);
  return result;
end $$;

create function cancel_claim(p_listing uuid) returns void
language plpgsql security definer set search_path = public as $$
declare old text;
begin
  perform 1 from listings where id = p_listing for update;
  delete from claims where listing_id = p_listing and user_id = auth.uid() and not collected returning status into old;
  if old = 'confirmed' then
    update claims set status = 'confirmed' where id =
      (select id from claims where listing_id = p_listing and status = 'waitlist' order by created_at limit 1);
  end if;
end $$;

-- Everything the app shows. Exact address is returned only to the donor and confirmed receivers.
create function feed(p_lat double precision default null, p_lng double precision default null)
returns table (id uuid, title text, servings int, address text, lat double precision, lng double precision,
  km double precision, expires_at timestamptz, created_at timestamptz, mine boolean,
  taken int, my_status text, claimants text, food_type text, phone text, code text, collected boolean)
language sql security definer set search_path = public as $$
  select l.id, l.title, l.servings,
    case when v.ok then l.address end, case when v.ok then l.lat else round(l.lat::numeric, 2)::float8 end,
    case when v.ok then l.lng else round(l.lng::numeric, 2)::float8 end,
    6371 * 2 * asin(sqrt(power(sin(radians(l.lat - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(l.lat)) * power(sin(radians(l.lng - p_lng) / 2), 2))),
    l.expires_at, l.created_at, l.owner = auth.uid(),
    (select count(*)::int from claims c where c.listing_id = l.id and c.status = 'confirmed'),
    v.status,
    case when l.owner = auth.uid() then
      (select string_agg(c.name || case when c.collected then ' (collected)' else '' end, ', ') from claims c where c.listing_id = l.id and c.status = 'confirmed') end,
    l.food_type, case when v.ok then l.phone end,
    (select c.code from claims c where c.listing_id = l.id and c.user_id = auth.uid() and c.status = 'confirmed'),
    coalesce((select c.collected from claims c where c.listing_id = l.id and c.user_id = auth.uid()), false)
  from listings l
  cross join lateral (
    select s.status, (l.owner = auth.uid() or coalesce(s.status = 'confirmed', false)) as ok
    from (select (select c.status from claims c where c.listing_id = l.id and c.user_id = auth.uid()) as status) s
  ) v
  where l.expires_at > now() or l.owner = auth.uid() or v.status is not null
  order by l.created_at desc
$$;
-- Donor types the receiver's code to confirm the handover.
create function collect_food(p_listing uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  update claims c set collected = true from listings l
  where l.id = p_listing and l.owner = auth.uid() and c.listing_id = l.id
    and c.code = p_code and c.status = 'confirmed' and not c.collected
  returning c.name into who;
  if who is null then raise exception 'Wrong or already used code'; end if;
  return who;
end $$;

create function impact() returns table (packets int, donations int, people int)
language sql security definer set search_path = public as $$
  select (select count(*)::int from claims where collected),
    (select count(*)::int from listings),
    (select count(distinct user_id)::int from claims where collected)
$$;
grant execute on function claim_food, cancel_claim, collect_food, feed, impact to authenticated;
