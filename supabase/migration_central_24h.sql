-- Central do dono: quem teve movimentação nas últimas 24 horas (janela móvel, não "desde a meia-noite").
-- Rode uma vez no SQL Editor. Pode rodar de novo sem problema.
create or replace function central_ativos_24h(p_token text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare r json;
begin
  perform central_check(p_token);
  with ev as (
    select p.id as uid, p.couple_id as cid, m.updated_at as at
      from moods m join profiles p on p.couple_id = m.couple_id and p.role = m.role
    union all
    select p.id, p.couple_id, s.updated_at
      from saudade_checks s join profiles p on p.couple_id = s.couple_id and p.role = s.role
    union all
    select p.id, p.couple_id, n.created_at
      from sweet_notes n join profiles p on p.couple_id = n.couple_id and p.role = n.role
    union all
    select p.id, p.couple_id, a.created_at
      from daily_challenge_answers a join profiles p on p.couple_id = a.couple_id and p.role = a.role
    union all
    select p.id, p.couple_id, o.created_at
      from app_opens o join profiles p on p.couple_id = o.couple_id and p.role = o.role
    union all
    select user_id, null::uuid, created_at from friend_moods
    union all
    select user_id, null::uuid, updated_at from friend_saudade_checks
  ),
  rec as (select * from ev where at > now() - interval '24 hours'),
  casais as (select cid, count(distinct uid) as pessoas from rec where cid is not null group by cid)
  select json_build_object(
    'people', (select count(distinct uid) from rec),
    'couples', (select count(*) from casais),
    'couples_both', (select count(*) from casais where pessoas >= 2),
    'logins', (select count(*) from auth.users where last_sign_in_at > now() - interval '24 hours'),
    'signups', (select count(*) from auth.users where created_at > now() - interval '24 hours')
  ) into r;
  return r;
end;
$$;
revoke all on function central_ativos_24h(text) from public;
grant execute on function central_ativos_24h(text) to anon, authenticated;
