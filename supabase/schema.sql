-- =====================================================================
-- Shaadi Planner: schema, Row Level Security and RPC functions
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Safe to re-run: tables use "if not exists", functions use "create or replace".
--
-- Access model: there is no login. RLS is ON for every table and there are
-- NO policies, so the anon (publishable) key cannot read or write any table
-- directly. Everything goes through SECURITY DEFINER functions below that
-- check an admin_token (planner) or invite_token (guest).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.weddings (
  id                 uuid primary key default gen_random_uuid(),
  admin_token        text not null unique,
  side               text not null check (side in ('bride','groom')),
  couple_names       text not null,
  city               text,
  total_budget       numeric not null default 0,
  monthly_income     numeric,
  saved_so_far       numeric not null default 0,
  gold_rate_per_tola numeric,
  created_at         timestamptz not null default now()
);

create table if not exists public.events (
  id         uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name       text not null,
  starts_at  timestamptz,
  venue      text,
  venue_type text not null default 'hall'
             check (venue_type in ('hall','home','roof','street','farmhouse','other')),
  sort       int not null default 0
);
create index if not exists events_wedding_idx on public.events(wedding_id);

create table if not exists public.budget_items (
  id         uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  event_id   uuid references public.events(id) on delete set null,
  category   text not null default 'other'
             check (category in ('clothes_bride','clothes_groom','jewellery_gold','food_menu','venue',
                                 'decor','photography','dowry','gifts','transport','mehndi_items','other')),
  label      text not null default '',
  planned    numeric not null default 0,
  spent      numeric not null default 0,
  gold_tola  numeric
);
create index if not exists budget_items_wedding_idx on public.budget_items(wedding_id);

create table if not exists public.loans (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.weddings(id) on delete cascade,
  lender_name text not null,
  amount      numeric not null default 0,
  taken_on    date,
  due_on      date,
  repaid      numeric not null default 0,
  note        text
);
create index if not exists loans_wedding_idx on public.loans(wedding_id);

create table if not exists public.guests (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings(id) on delete cascade,
  name         text not null,
  phone        text,
  family_group text
);
create index if not exists guests_wedding_idx on public.guests(wedding_id);

create table if not exists public.invites (
  id              uuid primary key default gen_random_uuid(),
  guest_id        uuid not null references public.guests(id) on delete cascade,
  event_id        uuid not null references public.events(id) on delete cascade,
  invite_token    text not null unique,
  template        text not null default 'classic' check (template in ('classic','floral')),
  first_opened_at timestamptz,
  open_count      int not null default 0,
  rsvp_status     text check (rsvp_status in ('yes','no','maybe')),
  rsvp_count      int,
  rsvp_note       text,
  rsvp_at         timestamptz,
  unique (guest_id, event_id)
);
create index if not exists invites_event_idx on public.invites(event_id);

create table if not exists public.salami (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.weddings(id) on delete cascade,
  event_id    uuid references public.events(id) on delete set null,
  giver_name  text not null,
  amount      numeric not null default 0,
  relation    text,
  received_at timestamptz not null default now(),
  note        text
);
create index if not exists salami_wedding_idx on public.salami(wedding_id);

create table if not exists public.layouts (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null unique references public.events(id) on delete cascade,
  shape      jsonb not null default '{}'::jsonb,
  items      jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Row Level Security: ON everywhere, no policies => no direct access
-- ---------------------------------------------------------------------
alter table public.weddings     enable row level security;
alter table public.events       enable row level security;
alter table public.budget_items enable row level security;
alter table public.loans        enable row level security;
alter table public.guests       enable row level security;
alter table public.invites      enable row level security;
alter table public.salami       enable row level security;
alter table public.layouts      enable row level security;

revoke all on public.weddings, public.events, public.budget_items, public.loans,
              public.guests, public.invites, public.salami, public.layouts
  from anon, authenticated;

-- ---------------------------------------------------------------------
-- Internal helpers (not callable from the browser)
-- ---------------------------------------------------------------------
create or replace function public._wedding_id(p_admin_token text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from weddings where admin_token = p_admin_token;
  if v_id is null then
    raise exception 'Wedding not found' using errcode = 'P0002';
  end if;
  return v_id;
end $$;

create or replace function public._num(v text)
returns numeric language sql immutable as $$
  select case when nullif(trim(v), '') is null then null else trim(v)::numeric end
$$;

create or replace function public._check_event(p_wedding_id uuid, p_event_id uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_event_id is not null and not exists
     (select 1 from events where id = p_event_id and wedding_id = p_wedding_id) then
    raise exception 'Event not found';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Weddings
-- ---------------------------------------------------------------------
-- payload: { side, couple_names, city, total_budget, monthly_income, saved_so_far,
--            gold_rate_per_tola, events: [{ name, starts_at, venue, venue_type }] }
create or replace function public.create_wedding(payload jsonb)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_token text := gen_random_uuid()::text;
  v_id    uuid;
  v_names text := left(trim(coalesce(payload->>'couple_names', '')), 120);
begin
  if v_names = '' then raise exception 'Couple names are required'; end if;
  if coalesce(payload->>'side', '') not in ('bride','groom') then
    raise exception 'Side must be bride or groom';
  end if;

  insert into weddings (admin_token, side, couple_names, city, total_budget,
                        monthly_income, saved_so_far, gold_rate_per_tola)
  values (v_token,
          payload->>'side',
          v_names,
          nullif(left(trim(coalesce(payload->>'city', '')), 80), ''),
          greatest(coalesce(_num(payload->>'total_budget'), 0), 0),
          _num(payload->>'monthly_income'),
          greatest(coalesce(_num(payload->>'saved_so_far'), 0), 0),
          _num(payload->>'gold_rate_per_tola'))
  returning id into v_id;

  insert into events (wedding_id, name, starts_at, venue, venue_type, sort)
  select v_id,
         left(trim(e.value->>'name'), 60),
         nullif(e.value->>'starts_at', '')::timestamptz,
         nullif(left(trim(coalesce(e.value->>'venue', '')), 160), ''),
         coalesce(nullif(e.value->>'venue_type', ''), 'hall'),
         (e.ord - 1)::int
  from jsonb_array_elements(coalesce(payload->'events', '[]'::jsonb)) with ordinality as e(value, ord)
  where trim(coalesce(e.value->>'name', '')) <> ''
  limit 20;

  return v_token;
end $$;

-- Everything the planner's dashboard needs. Returns null if the token is wrong.
create or replace function public.get_wedding(p_admin_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare w weddings;
begin
  select * into w from weddings where admin_token = p_admin_token;
  if w.id is null then return null; end if;

  return jsonb_build_object(
    'wedding', to_jsonb(w) - 'admin_token',
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.sort, e.starts_at)
                        from events e where e.wedding_id = w.id), '[]'::jsonb),
    'budget_items', coalesce((select jsonb_agg(to_jsonb(b) order by b.category, b.label)
                              from budget_items b where b.wedding_id = w.id), '[]'::jsonb),
    'loans', coalesce((select jsonb_agg(to_jsonb(l) order by l.due_on nulls last)
                       from loans l where l.wedding_id = w.id), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.name)
                        from guests g where g.wedding_id = w.id), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(to_jsonb(i))
                         from invites i join guests g on g.id = i.guest_id
                         where g.wedding_id = w.id), '[]'::jsonb),
    'invite_stats', (select jsonb_build_object(
                        'invited',  count(*),
                        'opened',   count(i.first_opened_at),
                        'unopened', count(*) - count(i.first_opened_at),
                        'coming',   coalesce(sum(i.rsvp_count) filter (where i.rsvp_status = 'yes'), 0),
                        'yes',      count(*) filter (where i.rsvp_status = 'yes'),
                        'no',       count(*) filter (where i.rsvp_status = 'no'),
                        'maybe',    count(*) filter (where i.rsvp_status = 'maybe'))
                     from invites i join guests g on g.id = i.guest_id
                     where g.wedding_id = w.id),
    'salami', coalesce((select jsonb_agg(to_jsonb(s) order by s.received_at desc)
                        from salami s where s.wedding_id = w.id), '[]'::jsonb),
    'salami_total', (select coalesce(sum(amount), 0) from salami where wedding_id = w.id),
    'layouts', coalesce((select jsonb_agg(to_jsonb(ly))
                         from layouts ly join events e on e.id = ly.event_id
                         where e.wedding_id = w.id), '[]'::jsonb)
  );
end $$;

-- Update wedding settings. Only keys present in payload are changed.
create or replace function public.update_wedding(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid := _wedding_id(p_admin_token); w weddings;
begin
  update weddings set
    side               = case when payload ? 'side' then payload->>'side' else side end,
    couple_names       = case when payload ? 'couple_names' then left(trim(payload->>'couple_names'), 120) else couple_names end,
    city               = case when payload ? 'city' then nullif(left(trim(coalesce(payload->>'city','')), 80), '') else city end,
    total_budget       = case when payload ? 'total_budget' then coalesce(_num(payload->>'total_budget'), 0) else total_budget end,
    monthly_income     = case when payload ? 'monthly_income' then _num(payload->>'monthly_income') else monthly_income end,
    saved_so_far       = case when payload ? 'saved_so_far' then coalesce(_num(payload->>'saved_so_far'), 0) else saved_so_far end,
    gold_rate_per_tola = case when payload ? 'gold_rate_per_tola' then _num(payload->>'gold_rate_per_tola') else gold_rate_per_tola end
  where id = v_id
  returning * into w;

  -- Keep gold items priced at the current rate
  if payload ? 'gold_rate_per_tola' and w.gold_rate_per_tola is not null then
    update budget_items set planned = gold_tola * w.gold_rate_per_tola
    where wedding_id = v_id and gold_tola is not null;
  end if;

  return to_jsonb(w) - 'admin_token';
end $$;

-- ---------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------
create or replace function public.upsert_event(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token); r events;
begin
  if nullif(payload->>'id', '') is not null then
    update events set
      name       = coalesce(nullif(left(trim(payload->>'name'), 60), ''), name),
      starts_at  = case when payload ? 'starts_at' then nullif(payload->>'starts_at','')::timestamptz else starts_at end,
      venue      = case when payload ? 'venue' then nullif(left(trim(coalesce(payload->>'venue','')), 160), '') else venue end,
      venue_type = coalesce(nullif(payload->>'venue_type', ''), venue_type),
      sort       = coalesce((payload->>'sort')::int, sort)
    where id = (payload->>'id')::uuid and wedding_id = v_wid
    returning * into r;
    if r.id is null then raise exception 'Event not found'; end if;
  else
    insert into events (wedding_id, name, starts_at, venue, venue_type, sort)
    values (v_wid,
            left(trim(payload->>'name'), 60),
            nullif(payload->>'starts_at','')::timestamptz,
            nullif(left(trim(coalesce(payload->>'venue','')), 160), ''),
            coalesce(nullif(payload->>'venue_type', ''), 'hall'),
            coalesce((payload->>'sort')::int,
                     (select coalesce(max(sort) + 1, 0) from events where wedding_id = v_wid)))
    returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.delete_event(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from events where id = p_id and wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Budget items (if gold_tola is set, planned = gold_tola * gold rate)
-- ---------------------------------------------------------------------
create or replace function public.upsert_budget_item(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_wid     uuid := _wedding_id(p_admin_token);
  v_event   uuid := nullif(payload->>'event_id', '')::uuid;
  v_tola    numeric := _num(payload->>'gold_tola');
  v_planned numeric := coalesce(_num(payload->>'planned'), 0);
  v_rate    numeric;
  r budget_items;
begin
  perform _check_event(v_wid, v_event);
  if v_tola is not null then
    select gold_rate_per_tola into v_rate from weddings where id = v_wid;
    if v_rate is not null then v_planned := v_tola * v_rate; end if;
  end if;

  if nullif(payload->>'id', '') is not null then
    update budget_items set
      event_id = v_event,
      category = coalesce(nullif(payload->>'category', ''), 'other'),
      label    = left(coalesce(payload->>'label', ''), 120),
      planned  = v_planned,
      spent    = coalesce(_num(payload->>'spent'), 0),
      gold_tola = v_tola
    where id = (payload->>'id')::uuid and wedding_id = v_wid
    returning * into r;
    if r.id is null then raise exception 'Budget item not found'; end if;
  else
    insert into budget_items (wedding_id, event_id, category, label, planned, spent, gold_tola)
    values (v_wid, v_event, coalesce(nullif(payload->>'category', ''), 'other'),
            left(coalesce(payload->>'label', ''), 120), v_planned,
            coalesce(_num(payload->>'spent'), 0), v_tola)
    returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.delete_budget_item(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from budget_items where id = p_id and wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Loans
-- ---------------------------------------------------------------------
create or replace function public.upsert_loan(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token); r loans;
begin
  if nullif(payload->>'id', '') is not null then
    update loans set
      lender_name = left(trim(payload->>'lender_name'), 80),
      amount      = coalesce(_num(payload->>'amount'), 0),
      taken_on    = nullif(payload->>'taken_on', '')::date,
      due_on      = nullif(payload->>'due_on', '')::date,
      repaid      = coalesce(_num(payload->>'repaid'), 0),
      note        = nullif(left(coalesce(payload->>'note', ''), 300), '')
    where id = (payload->>'id')::uuid and wedding_id = v_wid
    returning * into r;
    if r.id is null then raise exception 'Loan not found'; end if;
  else
    insert into loans (wedding_id, lender_name, amount, taken_on, due_on, repaid, note)
    values (v_wid, left(trim(payload->>'lender_name'), 80),
            coalesce(_num(payload->>'amount'), 0),
            nullif(payload->>'taken_on', '')::date,
            nullif(payload->>'due_on', '')::date,
            coalesce(_num(payload->>'repaid'), 0),
            nullif(left(coalesce(payload->>'note', ''), 300), ''))
    returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.delete_loan(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from loans where id = p_id and wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------
create or replace function public.upsert_guest(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token); r guests;
begin
  if trim(coalesce(payload->>'name', '')) = '' then raise exception 'Guest name is required'; end if;
  if nullif(payload->>'id', '') is not null then
    update guests set
      name         = left(trim(payload->>'name'), 120),
      phone        = nullif(left(trim(coalesce(payload->>'phone', '')), 30), ''),
      family_group = nullif(left(trim(coalesce(payload->>'family_group', '')), 60), '')
    where id = (payload->>'id')::uuid and wedding_id = v_wid
    returning * into r;
    if r.id is null then raise exception 'Guest not found'; end if;
  else
    insert into guests (wedding_id, name, phone, family_group)
    values (v_wid, left(trim(payload->>'name'), 120),
            nullif(left(trim(coalesce(payload->>'phone', '')), 30), ''),
            nullif(left(trim(coalesce(payload->>'family_group', '')), 60), ''))
    returning * into r;
  end if;
  return to_jsonb(r);
end $$;

-- Paste many names at once (one per line on the client)
create or replace function public.add_guests(p_admin_token text, p_names text[])
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token);
begin
  insert into guests (wedding_id, name)
  select v_wid, left(trim(n), 120)
  from unnest(p_names[1:500]) as n
  where trim(coalesce(n, '')) <> '';
  return coalesce((select jsonb_agg(to_jsonb(g) order by g.name)
                   from guests g where g.wedding_id = v_wid), '[]'::jsonb);
end $$;

create or replace function public.delete_guest(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from guests where id = p_id and wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Invites (planner side)
-- ---------------------------------------------------------------------
-- Creates one invite per (guest, event) pair; existing pairs are kept.
create or replace function public.create_invites(p_admin_token text, p_guest_ids uuid[],
                                                 p_event_ids uuid[], p_template text default 'classic')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token);
begin
  insert into invites (guest_id, event_id, invite_token, template)
  select g.id, e.id, gen_random_uuid()::text,
         case when p_template in ('classic','floral') then p_template else 'classic' end
  from guests g cross join events e
  where g.wedding_id = v_wid and e.wedding_id = v_wid
    and g.id = any(p_guest_ids) and e.id = any(p_event_ids)
  on conflict (guest_id, event_id) do nothing;

  return coalesce((select jsonb_agg(to_jsonb(i))
                   from invites i join guests g on g.id = i.guest_id
                   where g.wedding_id = v_wid), '[]'::jsonb);
end $$;

create or replace function public.upsert_invite(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token); r invites;
begin
  update invites i set
    template = case when payload->>'template' in ('classic','floral') then payload->>'template' else i.template end
  from guests g
  where i.id = (payload->>'id')::uuid and g.id = i.guest_id and g.wedding_id = v_wid
  returning i.* into r;
  if r.id is null then raise exception 'Invite not found'; end if;
  return to_jsonb(r);
end $$;

create or replace function public.delete_invite(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from invites i using guests g
  where i.id = p_id and g.id = i.guest_id and g.wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Invites (guest side, public). Never returns admin data or other guests.
-- ---------------------------------------------------------------------
create or replace function public.get_invite(p_invite_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'couple_names', w.couple_names,
    'side',         w.side,
    'city',         w.city,
    'event_name',   e.name,
    'starts_at',    e.starts_at,
    'venue',        e.venue,
    'venue_type',   e.venue_type,
    'template',     i.template,
    'guest_name',   g.name,
    'rsvp_status',  i.rsvp_status,
    'rsvp_count',   i.rsvp_count,
    'rsvp_note',    i.rsvp_note,
    'rsvp_at',      i.rsvp_at
  )
  from invites i
  join guests g   on g.id = i.guest_id
  join events e   on e.id = i.event_id
  join weddings w on w.id = g.wedding_id
  where i.invite_token = p_invite_token
$$;

-- Call ONLY from client-side JS after the card renders (WhatsApp's preview
-- crawler doesn't run JS, so it won't count as an open).
create or replace function public.mark_invite_opened(p_invite_token text)
returns void language sql volatile security definer set search_path = public as $$
  update invites
  set first_opened_at = coalesce(first_opened_at, now()),
      open_count      = open_count + 1
  where invite_token = p_invite_token
$$;

create or replace function public.submit_rsvp(p_invite_token text, p_status text,
                                              p_count int default null, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r invites;
begin
  if p_status not in ('yes','no','maybe') then raise exception 'Invalid RSVP'; end if;
  update invites set
    rsvp_status = p_status,
    rsvp_count  = case when p_status = 'no' then 0 else least(greatest(coalesce(p_count, 1), 0), 50) end,
    rsvp_note   = nullif(left(coalesce(p_note, ''), 500), ''),
    rsvp_at     = now()
  where invite_token = p_invite_token
  returning * into r;
  if r.id is null then raise exception 'Invite not found'; end if;
  return jsonb_build_object('rsvp_status', r.rsvp_status, 'rsvp_count', r.rsvp_count,
                            'rsvp_note', r.rsvp_note, 'rsvp_at', r.rsvp_at);
end $$;

-- ---------------------------------------------------------------------
-- Salami
-- ---------------------------------------------------------------------
create or replace function public.upsert_salami(p_admin_token text, payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_wid   uuid := _wedding_id(p_admin_token);
  v_event uuid := nullif(payload->>'event_id', '')::uuid;
  r salami;
begin
  perform _check_event(v_wid, v_event);
  if trim(coalesce(payload->>'giver_name', '')) = '' then raise exception 'Name is required'; end if;
  if nullif(payload->>'id', '') is not null then
    update salami set
      event_id   = v_event,
      giver_name = left(trim(payload->>'giver_name'), 120),
      amount     = coalesce(_num(payload->>'amount'), 0),
      relation   = nullif(left(trim(coalesce(payload->>'relation', '')), 60), ''),
      note       = nullif(left(coalesce(payload->>'note', ''), 300), '')
    where id = (payload->>'id')::uuid and wedding_id = v_wid
    returning * into r;
    if r.id is null then raise exception 'Entry not found'; end if;
  else
    insert into salami (wedding_id, event_id, giver_name, amount, relation, note)
    values (v_wid, v_event, left(trim(payload->>'giver_name'), 120),
            coalesce(_num(payload->>'amount'), 0),
            nullif(left(trim(coalesce(payload->>'relation', '')), 60), ''),
            nullif(left(coalesce(payload->>'note', ''), 300), ''))
    returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.delete_salami(p_admin_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from salami where id = p_id and wedding_id = _wedding_id(p_admin_token);
end $$;

-- ---------------------------------------------------------------------
-- Layouts (one per event)
-- ---------------------------------------------------------------------
create or replace function public.upsert_layout(p_admin_token text, p_event_id uuid,
                                                p_shape jsonb, p_items jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_wid uuid := _wedding_id(p_admin_token); r layouts;
begin
  if p_event_id is null then raise exception 'Event is required'; end if;
  perform _check_event(v_wid, p_event_id);
  insert into layouts (event_id, shape, items, updated_at)
  values (p_event_id, coalesce(p_shape, '{}'::jsonb), coalesce(p_items, '[]'::jsonb), now())
  on conflict (event_id) do update
    set shape = excluded.shape, items = excluded.items, updated_at = now()
  returning * into r;
  return to_jsonb(r);
end $$;

create or replace function public.delete_layout(p_admin_token text, p_event_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform _check_event(_wedding_id(p_admin_token), p_event_id);
  delete from layouts where event_id = p_event_id;
end $$;

-- ---------------------------------------------------------------------
-- Permissions: helpers are private; RPCs are callable with the anon key
-- ---------------------------------------------------------------------
revoke execute on function public._wedding_id(text)        from public, anon, authenticated;
revoke execute on function public._check_event(uuid, uuid) from public, anon, authenticated;

grant execute on function
  public.create_wedding(jsonb),
  public.get_wedding(text),
  public.update_wedding(text, jsonb),
  public.upsert_event(text, jsonb),          public.delete_event(text, uuid),
  public.upsert_budget_item(text, jsonb),    public.delete_budget_item(text, uuid),
  public.upsert_loan(text, jsonb),           public.delete_loan(text, uuid),
  public.upsert_guest(text, jsonb),          public.delete_guest(text, uuid),
  public.add_guests(text, text[]),
  public.create_invites(text, uuid[], uuid[], text),
  public.upsert_invite(text, jsonb),         public.delete_invite(text, uuid),
  public.get_invite(text),
  public.mark_invite_opened(text),
  public.submit_rsvp(text, text, int, text),
  public.upsert_salami(text, jsonb),         public.delete_salami(text, uuid),
  public.upsert_layout(text, uuid, jsonb, jsonb), public.delete_layout(text, uuid)
to anon, authenticated;

-- Ask the API to pick up the new functions straight away
notify pgrst, 'reload schema';
