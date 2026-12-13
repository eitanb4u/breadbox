-- ============================================================================
-- Breadbox database setup  ·  schema version 1
--
-- Run this ONCE in your own Supabase project:
--   Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- It is safe to run again (it only creates what is missing and refreshes
-- functions, triggers and policies).
--
-- All business rules live here (not only in the app), so the Breadbox app and
-- any AI connected through Supabase MCP follow exactly the same rules.
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.breadbox_meta (
  key   text primary key,
  value text not null
);

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  key         text unique,
  name        text not null check (length(btrim(name)) > 0),
  color       text not null default '#A79E92',
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now()
);

create table if not exists public.parts (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(btrim(name)) > 0),
  category_id    uuid references public.categories(id) deferrable initially immediate,
  manufacturer   text,
  model          text,
  quantity       integer not null default 1 check (quantity >= 0),
  specs          jsonb not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array'),
  description    text,
  datasheet_url  text,
  notes          text,
  photo_path     text,
  ai_provider    text,
  ai_model       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) > 0),
  description  text,
  notes        text,
  status       text not null default 'idea' check (status in ('idea', 'building', 'finished')),
  soldered     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.project_parts (
  project_id  uuid not null references public.projects(id) on delete cascade deferrable initially immediate,
  part_id     uuid not null references public.parts(id) on delete cascade deferrable initially immediate,
  quantity    integer not null default 1 check (quantity > 0),
  created_at  timestamptz not null default now(),
  primary key (project_id, part_id)
);

create index if not exists project_parts_part_id_idx on public.project_parts (part_id);
create index if not exists parts_category_id_idx on public.parts (category_id);

create table if not exists public.change_log (
  id          bigint generated always as identity primary key,
  tx_id       bigint not null,
  table_name  text not null,
  row_id      text not null,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  source      text not null check (source in ('app', 'ai', 'undo')),
  undo_of     bigint,
  changed_at  timestamptz not null default now()
);

create index if not exists change_log_tx_id_idx on public.change_log (tx_id);
create index if not exists change_log_undo_of_idx on public.change_log (undo_of) where undo_of is not null;

-- ---------------------------------------------------------------------------
-- Built-in categories (translated in the app by their key)
-- ---------------------------------------------------------------------------

insert into public.categories (key, name, color, sort_order) values
  ('microcontrollers', 'Microcontrollers',   '#E8833A', 10),
  ('sensors',          'Sensors',            '#2E9E5B', 20),
  ('displays',         'Displays',           '#7B5CC4', 30),
  ('motors',           'Motors & Drivers',   '#2F6FD6', 40),
  ('power',            'Power',              '#D64541', 50),
  ('passives',         'Passives',           '#E8B931', 60),
  ('modules',          'Modules',            '#1FA2A6', 70),
  ('connectors',       'Connectors & Wires', '#8A5A3C', 80),
  ('tools',            'Tools',              '#6B6157', 90),
  ('other',            'Other',              '#A79E92', 1000)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- True while undo_last_change() is replaying history: side-effect triggers
-- (timestamps, default category, soldered subtraction…) stay quiet then,
-- because the history already contains their effects.
create or replace function public.bb_is_undoing()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('breadbox.undoing', true), ''), '') <> '';
$$;

create or replace function public.part_reserved(p_part_id uuid)
returns integer language sql stable set search_path = '' as $$
  select coalesce(sum(pp.quantity), 0)::integer
  from public.project_parts pp
  join public.projects pr on pr.id = pp.project_id
  where pp.part_id = p_part_id
    and pr.status in ('building', 'finished');
$$;

create or replace function public.bb_check_part(p_part_id uuid)
returns void language plpgsql set search_path = '' as $$
declare
  v_quantity integer;
  v_name     text;
  v_reserved integer;
begin
  select quantity, name into v_quantity, v_name from public.parts where id = p_part_id;
  if not found then
    return;
  end if;
  v_reserved := public.part_reserved(p_part_id);
  if v_reserved > v_quantity then
    raise exception 'BREADBOX_NOT_ENOUGH: Not enough "%" in the box: you own %, but building/finished projects would reserve %.',
      v_name, v_quantity, v_reserved
      using errcode = 'check_violation',
            hint = 'Use fewer in the project, move a project back to idea, or raise the part quantity.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- History (change_log) trigger
-- ---------------------------------------------------------------------------

create or replace function public.bb_log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old    jsonb;
  v_new    jsonb;
  v_rec    jsonb;
  v_row_id text;
  v_undo   text := nullif(current_setting('breadbox.undoing', true), '');
  v_source text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;

  if tg_op = 'UPDATE' and v_old = v_new then
    return null;
  end if;

  v_rec := coalesce(v_new, v_old);
  if tg_table_name = 'project_parts' then
    v_row_id := (v_rec ->> 'project_id') || ':' || (v_rec ->> 'part_id');
  else
    v_row_id := v_rec ->> 'id';
  end if;

  v_source := case
    when v_undo is not null then 'undo'
    when current_setting('role', true) = 'authenticated' then 'app'
    else 'ai'
  end;

  insert into public.change_log (tx_id, table_name, row_id, action, old_data, new_data, source, undo_of)
  values (pg_current_xact_id()::text::bigint, tg_table_name, v_row_id, tg_op, v_old, v_new, v_source, v_undo::bigint);

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rule triggers
-- ---------------------------------------------------------------------------

create or replace function public.bb_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.bb_is_undoing() then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.bb_parts_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.bb_is_undoing() then
    return new;
  end if;
  new.name := btrim(new.name);
  if new.category_id is null then
    select id into new.category_id from public.categories where key = 'other';
  end if;
  return new;
end;
$$;

create or replace function public.bb_parts_before_delete()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_projects text;
begin
  if public.bb_is_undoing() then
    return old;
  end if;
  select string_agg(pr.name, ', ' order by pr.name) into v_projects
  from public.project_parts pp
  join public.projects pr on pr.id = pp.project_id
  where pp.part_id = old.id and pr.status in ('building', 'finished');

  if v_projects is not null then
    raise exception 'BREADBOX_PART_RESERVED: "%" is reserved by: %. Remove it from those projects first.', old.name, v_projects
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

create or replace function public.bb_parts_after_quantity()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.bb_check_part(new.id);
  return null;
end;
$$;

create or replace function public.bb_projects_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.bb_is_undoing() then
    return new;
  end if;
  new.name := btrim(new.name);
  if new.soldered and new.status <> 'finished' then
    raise exception 'BREADBOX_SOLDERED_NOT_FINISHED: Only a finished project can be marked soldered. Turn "soldered" off before moving "%" back to %.', new.name, new.status
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function public.bb_projects_after_status()
returns trigger language plpgsql set search_path = '' as $$
declare
  r record;
begin
  if new.status in ('building', 'finished') and old.status = 'idea' then
    for r in select part_id from public.project_parts where project_id = new.id loop
      perform public.bb_check_part(r.part_id);
    end loop;
  end if;
  return null;
end;
$$;

-- Deleting a SOLDERED project: its parts are gone for good, so their
-- quantities are subtracted from the inventory. Deleting any other project
-- just releases its parts (the cascade removes the links).
create or replace function public.bb_projects_before_delete()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_links jsonb;
  r       record;
begin
  if old.soldered and not public.bb_is_undoing() then
    select jsonb_agg(jsonb_build_object('part_id', part_id, 'quantity', quantity))
      into v_links
    from public.project_parts where project_id = old.id;

    delete from public.project_parts where project_id = old.id;

    for r in
      select x.part_id, x.quantity
      from jsonb_to_recordset(coalesce(v_links, '[]'::jsonb)) as x(part_id uuid, quantity integer)
    loop
      update public.parts
         set quantity = greatest(quantity - r.quantity, 0)
       where id = r.part_id;
    end loop;
  end if;
  return old;
end;
$$;

create or replace function public.bb_project_parts_after_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.bb_check_part(new.part_id);
  return null;
end;
$$;

create or replace function public.bb_categories_before_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.key is not null then
    raise exception 'BREADBOX_BUILTIN_CATEGORY: Built-in category "%" cannot be deleted.', old.name
      using errcode = 'check_violation';
  end if;
  if not public.bb_is_undoing() then
    update public.parts
       set category_id = (select id from public.categories where key = 'other')
     where category_id = old.id;
  end if;
  return old;
end;
$$;

-- (re)create triggers -------------------------------------------------------

drop trigger if exists bb_touch on public.parts;
create trigger bb_touch before update on public.parts
  for each row execute function public.bb_touch_updated_at();
drop trigger if exists bb_touch on public.projects;
create trigger bb_touch before update on public.projects
  for each row execute function public.bb_touch_updated_at();

drop trigger if exists bb_before_write on public.parts;
create trigger bb_before_write before insert or update on public.parts
  for each row execute function public.bb_parts_before_write();
drop trigger if exists bb_before_delete on public.parts;
create trigger bb_before_delete before delete on public.parts
  for each row execute function public.bb_parts_before_delete();
drop trigger if exists bb_after_quantity on public.parts;
create constraint trigger bb_after_quantity after update of quantity on public.parts
  deferrable initially immediate for each row execute function public.bb_parts_after_quantity();

drop trigger if exists bb_before_write on public.projects;
create trigger bb_before_write before insert or update on public.projects
  for each row execute function public.bb_projects_before_write();
drop trigger if exists bb_after_status on public.projects;
create constraint trigger bb_after_status after update of status on public.projects
  deferrable initially immediate for each row execute function public.bb_projects_after_status();
drop trigger if exists bb_before_delete on public.projects;
create trigger bb_before_delete before delete on public.projects
  for each row execute function public.bb_projects_before_delete();

drop trigger if exists bb_after_write on public.project_parts;
create constraint trigger bb_after_write after insert or update on public.project_parts
  deferrable initially immediate for each row execute function public.bb_project_parts_after_write();

drop trigger if exists bb_before_delete on public.categories;
create trigger bb_before_delete before delete on public.categories
  for each row execute function public.bb_categories_before_delete();

-- history triggers: named "zz_" so they run after the rule triggers
drop trigger if exists zz_log on public.categories;
create trigger zz_log after insert or update or delete on public.categories
  for each row execute function public.bb_log_change();
drop trigger if exists zz_log on public.parts;
create trigger zz_log after insert or update or delete on public.parts
  for each row execute function public.bb_log_change();
drop trigger if exists zz_log on public.projects;
create trigger zz_log after insert or update or delete on public.projects
  for each row execute function public.bb_log_change();
drop trigger if exists zz_log on public.project_parts;
create trigger zz_log after insert or update or delete on public.project_parts
  for each row execute function public.bb_log_change();

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

create or replace view public.inventory with (security_invoker = true) as
select
  p.id,
  p.name,
  c.name                              as category,
  c.key                               as category_key,
  p.manufacturer,
  p.model,
  p.quantity,
  coalesce(u.reserved, 0)             as reserved,
  p.quantity - coalesce(u.reserved, 0) as available,
  coalesce(u.used_in, '[]'::jsonb)    as used_in,
  p.specs,
  p.description,
  p.notes,
  p.datasheet_url,
  p.photo_path,
  p.category_id,
  p.created_at,
  p.updated_at
from public.parts p
left join public.categories c on c.id = p.category_id
left join lateral (
  select
    (sum(pp.quantity) filter (where pr.status in ('building', 'finished')))::integer as reserved,
    jsonb_agg(jsonb_build_object(
      'project_id', pr.id, 'project', pr.name, 'status', pr.status,
      'soldered', pr.soldered, 'quantity', pp.quantity) order by pr.name) as used_in
  from public.project_parts pp
  join public.projects pr on pr.id = pp.project_id
  where pp.part_id = p.id
) u on true;

create or replace view public.project_overview with (security_invoker = true) as
select
  pr.id,
  pr.name,
  pr.description,
  pr.notes,
  pr.status,
  pr.soldered,
  pr.created_at,
  pr.updated_at,
  coalesce(x.parts, '[]'::jsonb)      as parts,
  coalesce(x.part_count, 0)           as part_count,
  coalesce(x.missing_count, 0)        as missing_count
from public.projects pr
left join lateral (
  select
    jsonb_agg(jsonb_build_object(
      'part_id', i.id, 'name', i.name, 'category_key', i.category_key,
      'quantity', pp.quantity, 'owned', i.quantity,
      'available', i.available, 'photo_path', i.photo_path) order by i.name) as parts,
    count(*)::integer as part_count,
    (count(*) filter (where pr.status = 'idea' and pp.quantity > i.available))::integer as missing_count
  from public.project_parts pp
  join public.inventory i on i.id = pp.part_id
  where pp.project_id = pr.id
) x on true;

-- ---------------------------------------------------------------------------
-- Functions for the app and for AI assistants
-- ---------------------------------------------------------------------------

create or replace function public.set_project_part(p_project_id uuid, p_part_id uuid, p_quantity integer)
returns void language plpgsql set search_path = '' as $$
begin
  if p_quantity is null or p_quantity <= 0 then
    delete from public.project_parts where project_id = p_project_id and part_id = p_part_id;
  else
    insert into public.project_parts (project_id, part_id, quantity)
    values (p_project_id, p_part_id, p_quantity)
    on conflict (project_id, part_id) do update set quantity = excluded.quantity;
  end if;
end;
$$;

create or replace function public.delete_project(p_project_id uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_project public.projects;
  v_parts   jsonb;
begin
  select * into v_project from public.projects where id = p_project_id;
  if not found then
    raise exception 'BREADBOX_NOT_FOUND: Project not found.' using errcode = 'no_data_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('part_id', p.id, 'name', p.name, 'quantity', pp.quantity)), '[]'::jsonb)
    into v_parts
  from public.project_parts pp join public.parts p on p.id = pp.part_id
  where pp.project_id = p_project_id;

  delete from public.projects where id = p_project_id;

  return jsonb_build_object(
    'project', v_project.name,
    'effect', case when v_project.soldered then 'subtracted' else 'released' end,
    'parts', v_parts);
end;
$$;

create or replace function public.find_similar_parts(p_name text, p_model text default null, p_limit integer default 5)
returns table (id uuid, name text, model text, manufacturer text, quantity integer, score real)
-- search_path includes "extensions" and "public" because pg_trgm may live in either
language sql stable set search_path = pg_catalog, public, extensions as $$
  select s.id, s.name, s.model, s.manufacturer, s.quantity, s.score
  from (
    select
      p.id, p.name, p.model, p.manufacturer, p.quantity,
      greatest(
        similarity(lower(p.name), lower(coalesce(p_name, ''))),
        case
          when nullif(btrim(p_model), '') is not null and p.model is not null
           and regexp_replace(lower(p.model), '[^a-z0-9]', '', 'g') = regexp_replace(lower(p_model), '[^a-z0-9]', '', 'g')
          then 1.0
          when nullif(btrim(p_model), '') is not null and p.model is not null
          then similarity(lower(p.model), lower(p_model))
          else 0
        end
      )::real as score
    from public.parts p
  ) s
  where s.score >= 0.4
  order by s.score desc, s.name
  limit greatest(coalesce(p_limit, 5), 1);
$$;

create or replace function public.bb_apply_inverse(p_table text, p_action text, p_old jsonb, p_new jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  v_cols  text;
  v_rcols text;
  v_where text;
  v_key   jsonb := coalesce(p_new, p_old);
begin
  if p_table not in ('categories', 'parts', 'projects', 'project_parts') then
    raise exception 'BREADBOX_UNDO: unknown table %', p_table;
  end if;

  if p_table = 'project_parts' then
    v_where := format('project_id = %L::uuid and part_id = %L::uuid', v_key ->> 'project_id', v_key ->> 'part_id');
  else
    v_where := format('id = %L::uuid', v_key ->> 'id');
  end if;

  if p_action = 'INSERT' then
    execute format('delete from public.%I where %s', p_table, v_where);
  elsif p_action = 'DELETE' then
    -- "do nothing": the row may already be back if a cascade was replayed first
    execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1) on conflict do nothing', p_table, p_table)
      using p_old;
  elsif p_action = 'UPDATE' then
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
           string_agg('r.' || quote_ident(a.attname), ', ' order by a.attnum)
      into v_cols, v_rcols
    from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', p_table)::regclass
      and a.attnum > 0 and not a.attisdropped;
    execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r) where %s',
                   p_table, v_cols, v_rcols, p_table, v_where)
      using p_old;
  end if;
end;
$$;

-- Undo the most recent change (one whole action: e.g. deleting a soldered
-- project + the part quantities it subtracted). Call repeatedly to go back
-- further. Strictly last-in-first-out, so every step restores a state that
-- really existed.
create or replace function public.undo_last_change()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_tx    bigint;
  v_count integer := 0;
  r       record;
begin
  select t.tx_id into v_tx
  from (
    select l.tx_id, max(l.id) as last_id
    from public.change_log l
    where l.source <> 'undo'
      and not exists (select 1 from public.change_log u where u.undo_of = l.tx_id)
    group by l.tx_id
  ) t
  order by t.last_id desc
  limit 1;

  if v_tx is null then
    return jsonb_build_object('undone', false, 'changes', 0);
  end if;

  -- Foreign keys and reservation checks are verified once, on the final
  -- restored state, so the replay order of the history doesn't matter.
  set constraints all deferred;
  perform set_config('breadbox.undoing', v_tx::text, true);
  for r in
    select * from public.change_log where tx_id = v_tx and source <> 'undo' order by id desc
  loop
    perform public.bb_apply_inverse(r.table_name, r.action, r.old_data, r.new_data);
    v_count := v_count + 1;
  end loop;
  perform set_config('breadbox.undoing', '', true);

  return jsonb_build_object('undone', true, 'tx_id', v_tx, 'changes', v_count);
end;
$$;

-- Full backup as one JSON document (the app's "Export backup").
create or replace function public.export_backup()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'app', 'breadbox',
    'schema_version', (select value from public.breadbox_meta where key = 'schema_version'),
    'exported_at', now(),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order) from public.categories c), '[]'::jsonb),
    'parts', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.parts p), '[]'::jsonb),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.projects p), '[]'::jsonb),
    'project_parts', coalesce((select jsonb_agg(to_jsonb(pp)) from public.project_parts pp), '[]'::jsonb)
  );
$$;

-- Restore from export_backup() output. Adds/overwrites rows by id; never
-- deletes anything that exists only in the database.
create or replace function public.import_backup(p_backup jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_cats  jsonb := coalesce(p_backup -> 'categories', '[]'::jsonb);
  v_parts jsonb := coalesce(p_backup -> 'parts', '[]'::jsonb);
  v_projs jsonb := coalesce(p_backup -> 'projects', '[]'::jsonb);
  v_links jsonb := coalesce(p_backup -> 'project_parts', '[]'::jsonb);
begin
  if p_backup ->> 'app' is distinct from 'breadbox' then
    raise exception 'BREADBOX_BAD_BACKUP: This file is not a Breadbox backup.' using errcode = 'invalid_parameter_value';
  end if;

  -- custom categories (built-in ones already exist and are matched by key)
  insert into public.categories as t (id, key, name, color, sort_order)
  select c.id, null, c.name, coalesce(c.color, '#A79E92'), coalesce(c.sort_order, 100)
  from jsonb_populate_recordset(null::public.categories, v_cats) c
  where c.key is null
  on conflict (id) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order;

  insert into public.parts as t
    (id, name, category_id, manufacturer, model, quantity, specs, description,
     datasheet_url, notes, photo_path, ai_provider, ai_model, created_at)
  select
    p.id, p.name,
    coalesce(
      (select e.id from public.categories e
         join jsonb_populate_recordset(null::public.categories, v_cats) bc on bc.key = e.key
        where bc.id = p.category_id),
      (select e.id from public.categories e where e.id = p.category_id)),
    p.manufacturer, p.model, greatest(coalesce(p.quantity, 0), 0), coalesce(p.specs, '[]'::jsonb), p.description,
    p.datasheet_url, p.notes, p.photo_path, p.ai_provider, p.ai_model, coalesce(p.created_at, now())
  from jsonb_populate_recordset(null::public.parts, v_parts) p
  on conflict (id) do update set
    name = excluded.name, category_id = excluded.category_id, manufacturer = excluded.manufacturer,
    model = excluded.model, quantity = greatest(excluded.quantity, public.part_reserved(t.id)),
    specs = excluded.specs, description = excluded.description,
    datasheet_url = excluded.datasheet_url, notes = excluded.notes, photo_path = excluded.photo_path,
    ai_provider = excluded.ai_provider, ai_model = excluded.ai_model;

  -- projects first as ideas, links next, then the real status, so the
  -- reservation checks run once against the full picture
  insert into public.projects as t (id, name, description, notes, status, soldered, created_at)
  select b.id, b.name, b.description, b.notes, 'idea', false, coalesce(b.created_at, now())
  from jsonb_populate_recordset(null::public.projects, v_projs) b
  on conflict (id) do update set name = excluded.name, description = excluded.description, notes = excluded.notes;

  insert into public.project_parts as t (project_id, part_id, quantity)
  select l.project_id, l.part_id, l.quantity
  from jsonb_populate_recordset(null::public.project_parts, v_links) l
  where l.quantity > 0
  on conflict (project_id, part_id) do update set quantity = excluded.quantity;

  update public.projects pr
     set status = coalesce(b.status, 'idea'), soldered = coalesce(b.soldered, false)
    from jsonb_populate_recordset(null::public.projects, v_projs) b
   where pr.id = b.id;

  return jsonb_build_object(
    'parts', jsonb_array_length(v_parts),
    'projects', jsonb_array_length(v_projs));
end;
$$;

-- ---------------------------------------------------------------------------
-- Security: only the signed-in owner (role "authenticated") may use the data.
-- The public anon key alone can do nothing.
-- ---------------------------------------------------------------------------

alter table public.breadbox_meta enable row level security;
alter table public.categories    enable row level security;
alter table public.parts         enable row level security;
alter table public.projects      enable row level security;
alter table public.project_parts enable row level security;
alter table public.change_log    enable row level security;

do $$
declare
  t text;
begin
  -- roles exist on every Supabase project; created here only for local tests
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;

  foreach t in array array['categories', 'parts', 'projects', 'project_parts'] loop
    execute format('drop policy if exists "owner full access" on public.%I', t);
    execute format('create policy "owner full access" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  foreach t in array array['breadbox_meta', 'change_log'] loop
    execute format('drop policy if exists "owner can read" on public.%I', t);
    execute format('create policy "owner can read" on public.%I for select to authenticated using (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;

  revoke all on public.inventory, public.project_overview from anon;
  grant select on public.inventory, public.project_overview to authenticated;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.part_reserved(uuid)',
    'public.set_project_part(uuid, uuid, integer)',
    'public.delete_project(uuid)',
    'public.find_similar_parts(text, text, integer)',
    'public.undo_last_change()',
    'public.export_backup()',
    'public.import_backup(jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;

  foreach f in array array[
    'public.bb_is_undoing()', 'public.bb_check_part(uuid)', 'public.bb_apply_inverse(text, text, jsonb, jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Supabase-only parts (skipped automatically when not running on Supabase)
-- ---------------------------------------------------------------------------

-- Photo storage: private bucket, signed-in owner only.
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema not found – skipping photo bucket';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('part-photos', 'part-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;

  drop policy if exists "breadbox photos select" on storage.objects;
  drop policy if exists "breadbox photos insert" on storage.objects;
  drop policy if exists "breadbox photos update" on storage.objects;
  drop policy if exists "breadbox photos delete" on storage.objects;
  create policy "breadbox photos select" on storage.objects for select to authenticated using (bucket_id = 'part-photos');
  create policy "breadbox photos insert" on storage.objects for insert to authenticated with check (bucket_id = 'part-photos');
  create policy "breadbox photos update" on storage.objects for update to authenticated using (bucket_id = 'part-photos');
  create policy "breadbox photos delete" on storage.objects for delete to authenticated using (bucket_id = 'part-photos');
end;
$$;

-- Lock sign-ups: only ONE account (yours) can ever be created in this project.
create or replace function public.bb_single_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'This Breadbox database already has an owner. Sign-ups are closed.';
  end if;
  return new;
end;
$$;
revoke execute on function public.bb_single_owner() from public, anon, authenticated;

do $$
begin
  if to_regclass('auth.users') is null then
    raise notice 'auth schema not found – skipping single-owner lock';
    return;
  end if;
  begin
    drop trigger if exists bb_single_owner on auth.users;
    create trigger bb_single_owner before insert on auth.users
      for each row execute function public.bb_single_owner();
  exception when others then
    raise notice 'Could not add the single-owner lock (%). Turn off "Allow new users to sign up" in Authentication settings instead.', sqlerrm;
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Descriptions (read by AI assistants connected through Supabase MCP)
-- ---------------------------------------------------------------------------

comment on table public.breadbox_meta is 'Breadbox settings. Row key=ai_guide holds the rules an AI assistant must follow when using this database. READ IT FIRST.';
comment on table public.categories is 'Part categories. Built-in ones have a key (translated by the app) and cannot be deleted. Deleting a custom one moves its parts to "other".';
comment on table public.parts is 'Every electronics part the owner has. quantity = total owned (never negative). To see how many are free, query the inventory view, not this table.';
comment on column public.parts.specs is 'Ordered list of specs: [{"label":"Voltage","value":"3.3V"}, …]';
comment on column public.parts.photo_path is 'Object path inside the private Storage bucket "part-photos".';
comment on table public.projects is 'Hardware projects. status: idea (reserves nothing) → building → finished (both reserve their parts). soldered=true only when finished: parts stay reserved forever and DELETING the project SUBTRACTS them from parts.quantity. Deleting a non-soldered project releases its parts.';
comment on table public.project_parts is 'Which parts a project uses and how many. Use set_project_part() to change. Building/finished projects can never reserve more than owned (the database rejects it).';
comment on table public.change_log is 'Automatic history of every change (source: app, ai, undo). Use undo_last_change() to revert the latest action. Read-only.';
comment on view public.inventory is 'Best place to answer "what do I have?": each part with category, quantity, reserved, available (free to use) and used_in (projects).';
comment on view public.project_overview is 'Each project with its parts, quantities, and for ideas how many parts are missing.';
comment on function public.set_project_part(uuid, uuid, integer) is 'Set how many of a part a project uses (0 removes it). Fails if a building/finished project would reserve more than available.';
comment on function public.delete_project(uuid) is 'Delete a project and return what happened: effect=released (parts back in the box) or subtracted (soldered: quantities removed from inventory).';
comment on function public.find_similar_parts(text, text, integer) is 'Fuzzy search for parts by name and/or model, to avoid duplicates. Returns matches with a 0..1 score.';
comment on function public.undo_last_change() is 'Undo the most recent action (whole transaction). Call again to go further back.';
comment on function public.part_reserved(uuid) is 'How many units of a part are reserved by building/finished projects.';

insert into public.breadbox_meta (key, value) values
  ('schema_version', '1'),
  ('ai_guide', $guide$
You are helping the owner of this Breadbox electronics inventory.
- To see what they own and what is free, query the view public.inventory (columns quantity, reserved, available, used_in).
- To see projects, query public.project_overview.
- Project status: idea (reserves nothing), building and finished (reserve their parts). A finished project can be soldered.
- Link parts to a project with: select set_project_part(project_id, part_id, quantity); (quantity 0 removes the link).
- Delete a project with: select delete_project(project_id); Soldered projects SUBTRACT their parts from the inventory, others release them. Always tell the owner which will happen and ask before deleting.
- When the owner says they used up / lost / added parts, update public.parts.quantity.
- Before adding a new part, check for duplicates with: select * from find_similar_parts('name', 'model');
- Never drop, truncate or alter tables, and never bulk-delete. Ask before any change that removes data.
- Every change is recorded in public.change_log; the owner can undo with undo_last_change().
$guide$)
on conflict (key) do update set value = excluded.value;
