-- ============================================================
-- CENTRAL DO DONO: visão geral do app, só para o dono, com senha
-- ============================================================
-- Rode este arquivo inteiro no SQL Editor do Supabase (é seguro rodar mais de uma vez).
-- Depois, rode UMA vez a linha do final, trocando pela senha que você quiser (mínimo 10 caracteres).
--
-- Privacidade: a central mostra só NÚMEROS agregados. Nada de nome, e-mail, humor, recados,
-- fotos ou qualquer conteúdo de casal ou turma.
-- Segurança: senha guardada com hash (bcrypt), sessão temporária de 8 horas, bloqueio de 10
-- minutos depois de 8 senhas erradas, e nenhuma tabela daqui tem policy (a API não lê nada direto).

create extension if not exists pgcrypto with schema extensions;

-- ---------- tabelas ----------
create table if not exists central_admin (
  id int primary key default 1 check (id = 1),
  pw_hash text not null
);
alter table central_admin enable row level security;

create table if not exists central_attempts (
  id bigserial primary key,
  at timestamptz not null default now(),
  ok boolean not null
);
alter table central_attempts enable row level security;

create table if not exists central_sessions (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table central_sessions enable row level security;

-- números que só você sabe (ex.: instalações da Play Store, que vêm do Play Console)
create table if not exists app_admin_notes (
  name text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);
alter table app_admin_notes enable row level security;

-- contagem anônima de aparelhos: um número aleatório guardado no aparelho, sem ligação com a conta
create table if not exists app_devices (
  device_id uuid primary key,
  kind text not null default 'site' check (kind in ('site', 'navegador', 'pwa', 'play')),
  first_seen date not null,
  last_seen date not null,
  days int not null default 1
);
alter table app_devices enable row level security;

create table if not exists app_device_days (
  day date not null,
  device_id uuid not null,
  primary key (day, device_id)
);
alter table app_device_days enable row level security;

-- ---------- o app e o site avisam que um aparelho apareceu ----------
-- kind: site (visitou o site), navegador (abriu o app no navegador), pwa (instalado na tela inicial), play (app da Play Store)
create or replace function track_device(p_device uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  rk int;
begin
  if p_device is null or p_kind not in ('site', 'navegador', 'pwa', 'play') then return; end if;
  rk := case p_kind when 'play' then 4 when 'pwa' then 3 when 'navegador' then 2 else 1 end;
  insert into app_devices (device_id, kind, first_seen, last_seen)
  values (p_device, p_kind, hoje, hoje)
  on conflict (device_id) do update set
    days = app_devices.days + case when app_devices.last_seen < hoje then 1 else 0 end,
    last_seen = hoje,
    kind = case
      when rk > case app_devices.kind when 'play' then 4 when 'pwa' then 3 when 'navegador' then 2 else 1 end then p_kind
      else app_devices.kind
    end;
  insert into app_device_days (day, device_id) values (hoje, p_device) on conflict do nothing;
  -- limpeza ocasional: dias de aparelho com mais de 120 dias
  if random() < 0.01 then
    delete from app_device_days where day < hoje - 120;
  end if;
end;
$$;
revoke all on function track_device(uuid, text) from public;
grant execute on function track_device(uuid, text) to anon, authenticated;

-- ---------- senha e sessão ----------
-- só pelo SQL Editor (não existe pela API)
create or replace function central_set_password(p_pw text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_pw is null or char_length(p_pw) < 10 then
    raise exception 'use uma senha com pelo menos 10 caracteres';
  end if;
  insert into central_admin (id, pw_hash) values (1, crypt(p_pw, gen_salt('bf', 10)))
  on conflict (id) do update set pw_hash = excluded.pw_hash;
  delete from central_sessions;
  return 'senha da central definida';
end;
$$;
revoke all on function central_set_password(text) from public, anon, authenticated;

-- devolve json (não levanta erro) para o registro da tentativa não ser desfeito
create or replace function central_login(p_pw text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  fails int;
  h text;
  tok text;
begin
  delete from central_attempts where at < now() - interval '1 day';
  delete from central_sessions where expires_at < now();
  select count(*) into fails from central_attempts where ok = false and at > now() - interval '10 minutes';
  if fails >= 8 then
    perform pg_sleep(1.5);
    return json_build_object('ok', false, 'error', 'bloqueado', 'message', 'Muitas tentativas. Espere 10 minutos.');
  end if;
  select pw_hash into h from central_admin where id = 1;
  if h is null or p_pw is null or crypt(p_pw, h) <> h then
    insert into central_attempts (ok) values (false);
    perform pg_sleep(1.5);
    return json_build_object('ok', false, 'error', 'negado', 'message', 'Senha incorreta.');
  end if;
  insert into central_attempts (ok) values (true);
  tok := encode(gen_random_bytes(32), 'hex');
  insert into central_sessions (token_hash, expires_at)
  values (encode(digest(tok, 'sha256'), 'hex'), now() + interval '8 hours');
  return json_build_object('ok', true, 'token', tok);
end;
$$;
revoke all on function central_login(text) from public;
grant execute on function central_login(text) to anon, authenticated;

create or replace function central_check(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_token is null or not exists (
    select 1 from central_sessions
    where token_hash = encode(digest(p_token, 'sha256'), 'hex') and expires_at > now()
  ) then
    perform pg_sleep(1);
    raise exception 'sessao invalida';
  end if;
end;
$$;
revoke all on function central_check(text) from public, anon, authenticated;

create or replace function central_logout(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from central_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;
revoke all on function central_logout(text) from public;
grant execute on function central_logout(text) to anon, authenticated;

-- números manuais (Play Store etc.)
create or replace function central_set_note(p_token text, p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform central_check(p_token);
  if p_name not in ('play_installs', 'play_testers', 'play_status', 'anotacao') then
    raise exception 'campo desconhecido';
  end if;
  insert into app_admin_notes (name, value, updated_at) values (p_name, left(coalesce(p_value, ''), 200), now())
  on conflict (name) do update set value = excluded.value, updated_at = now();
end;
$$;
revoke all on function central_set_note(text, text, text) from public;
grant execute on function central_set_note(text, text, text) to anon, authenticated;

-- ---------- a visão geral ----------
create or replace function central_overview(p_token text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r json;
begin
  perform central_check(p_token);

  with
  users_ok as (
    select id, created_at, (created_at at time zone 'America/Sao_Paulo')::date as d,
           coalesce(raw_app_meta_data->>'provider', '') as provider,
           coalesce(is_anonymous, false) as anon
    from auth.users
  ),
  -- quem usou o app em cada dia (casal: abriu o app; turma: registrou humor ou saudade)
  act as (
    select p.id as uid, o.day from app_opens o join profiles p on p.couple_id = o.couple_id and p.role = o.role where o.day >= hoje - 29
    union
    select user_id, day from friend_moods where day >= hoje - 29
    union
    select user_id, day from friend_saudade_checks where day >= hoje - 29
  ),
  days30 as (select generate_series(hoje - 29, hoje, interval '1 day')::date as day)
  select json_build_object(
    'generated_at', now(),
    'today', hoje,
    'users', json_build_object(
      'total', (select count(*) from users_ok),
      'google', (select count(*) from users_ok where provider = 'google'),
      'anonymous', (select count(*) from users_ok where anon or provider = 'anonymous'),
      'in_couple', (select count(*) from profiles),
      'in_groups', (select count(distinct user_id) from friend_members),
      'in_both', (select count(*) from (select user_id from friend_members where user_id in (select id from profiles) group by user_id) x)
    ),
    'signups', json_build_object(
      'today', (select count(*) from users_ok where d = hoje),
      'd7', (select count(*) from users_ok where d >= hoje - 6),
      'd30', (select count(*) from users_ok where d >= hoje - 29),
      'daily', (select json_agg(json_build_object('day', d.day, 'n', (select count(*) from users_ok u where u.d = d.day)) order by d.day) from days30 d)
    ),
    'couples', json_build_object(
      'total', (select count(*) from couples),
      'complete', (select count(*) from (select couple_id from profiles group by couple_id having count(*) = 2) x),
      'new_7d', (select count(*) from couples where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 6)
    ),
    'groups', json_build_object(
      'total', (select count(*) from friend_groups),
      'members', (select count(*) from friend_members),
      'avg_size', (select coalesce(round(avg(n), 1), 0) from (select count(*) n from friend_members group by friend_group_id) x),
      'new_7d', (select count(*) from friend_groups where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 6)
    ),
    'active', json_build_object(
      'today', (select count(distinct uid) from act where day = hoje),
      'd7', (select count(distinct uid) from act where day >= hoje - 6),
      'd30', (select count(distinct uid) from act),
      'daily', (select json_agg(json_build_object('day', d.day, 'n', (select count(distinct uid) from act a where a.day = d.day)) order by d.day) from days30 d)
    ),
    'retention', json_build_object(
      'older_than_7d', (select count(*) from users_ok where d <= hoje - 7 and not anon),
      'returned_7d', (select count(distinct a.uid) from act a join users_ok u on u.id = a.uid where u.d <= hoje - 7 and a.day >= hoje - 6)
    ),
    'features_30d', json_build_object(
      'humor', (select count(*) from moods where day >= hoje - 29) + (select count(*) from friend_moods where day >= hoje - 29),
      'saudade', (select count(*) from saudade_checks where day >= hoje - 29) + (select count(*) from friend_saudade_checks where day >= hoje - 29),
      'recados', (select count(*) from sweet_notes where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29),
      'encontros', (select count(*) from encounters where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29) + (select count(*) from friend_events where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29),
      'desafios', (select count(*) from daily_challenge_answers where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29) + (select count(*) from friend_challenge_answers where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29),
      'mimos', (select count(*) from shop_redemptions where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29) + (select count(*) from friend_redemptions where (created_at at time zone 'America/Sao_Paulo')::date >= hoje - 29)
    ),
    'devices', json_build_object(
      'total', (select count(*) from app_devices),
      'site', (select count(*) from app_devices where kind = 'site'),
      'navegador', (select count(*) from app_devices where kind = 'navegador'),
      'pwa', (select count(*) from app_devices where kind = 'pwa'),
      'play', (select count(*) from app_devices where kind = 'play'),
      'new_7d', (select count(*) from app_devices where first_seen >= hoje - 6),
      'new_30d', (select count(*) from app_devices where first_seen >= hoje - 29),
      'active_7d', (select count(*) from app_devices where last_seen >= hoje - 6),
      'since', (select min(first_seen) from app_devices),
      'daily_new', (select json_agg(json_build_object('day', d.day, 'n', (select count(*) from app_devices a where a.first_seen = d.day)) order by d.day) from days30 d)
    ),
    'plans', json_build_object(
      'paid', (select count(*) from user_plans where plan is not null and plan <> 'gratis' and (plan_expires_at is null or plan_expires_at > now())),
      'by_plan', (select coalesce(json_object_agg(plan, n), '{}'::json) from (select plan, count(*) n from user_plans where plan is not null and plan <> 'gratis' and (plan_expires_at is null or plan_expires_at > now()) group by plan) x)
    ),
    'health', json_build_object(
      'errors_7d', (select count(*) from app_errors where created_at > now() - interval '7 days'),
      'errors_people_7d', (select count(distinct user_id) from app_errors where created_at > now() - interval '7 days'),
      'reports_30d', (select count(*) from content_reports where created_at > now() - interval '30 days')
    ),
    'notes', (select coalesce(json_object_agg(name, json_build_object('value', value, 'at', updated_at)), '{}'::json) from app_admin_notes)
  ) into r;
  return r;
end;
$$;
revoke all on function central_overview(text) from public;
grant execute on function central_overview(text) to anon, authenticated;

-- ============================================================
-- DEPOIS de rodar tudo acima, rode esta linha UMA vez (troque pela sua senha, mínimo 10 caracteres):
--   select central_set_password('SUA-SENHA-AQUI');
-- Para trocar a senha depois, rode a mesma linha com a senha nova (isso encerra as sessões abertas).
-- ============================================================
