-- ARDEN: EL LABERINTO ARCANO — Reto diario
-- Ejecutar en el SQL Editor de Supabase (después de MENU_Y_RANKING_SUPABASE.sql).
-- No modifica cuentas, progreso ni estadísticas existentes.
-- Sin este script el reto diario funciona igual; solo falta la clasificación en línea.

create table if not exists public.arden_daily_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  score integer not null check (score between 0 and 20000),
  seconds integer not null check (seconds between 20 and 7200),
  relics integer not null check (relics between 0 and 40),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.arden_daily_scores enable row level security;
revoke all on table public.arden_daily_scores from anon, authenticated;
-- Sin políticas: la tabla solo se toca mediante las dos funciones de abajo.

create or replace function public.submit_arden_daily(
  p_day date, p_score integer, p_seconds integer, p_relics integer
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Inicia sesión para publicar tu marca';
  end if;
  if p_day <> (now() at time zone 'utc')::date then
    raise exception 'El reto de ese día ya no está disponible';
  end if;
  if p_score < 0 or p_score > 20000 or p_seconds < 20 or p_seconds > 7200
     or p_relics < 0 or p_relics > 40 then
    raise exception 'Marca no válida';
  end if;
  insert into public.arden_daily_scores (user_id, day, score, seconds, relics)
  values ((select auth.uid()), p_day, p_score, p_seconds, p_relics)
  on conflict (user_id, day) do update
    set score = excluded.score, seconds = excluded.seconds,
        relics = excluded.relics, updated_at = now()
    where excluded.score > public.arden_daily_scores.score;
end;
$$;

-- Top 20 del día. Solo se muestra el alias de quienes aceptaron aparecer en el ranking;
-- el resto aparece como "Aventurero anónimo". Nunca se exponen correos ni identificadores.
create or replace function public.get_arden_daily(p_day date)
returns table (nickname text, score integer, seconds integer, relics integer, is_me boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Inicia sesión para consultar la clasificación';
  end if;
  return query
  select coalesce(case when p.visible then p.nickname end, 'Aventurero anónimo'),
         s.score, s.seconds, s.relics,
         s.user_id = (select auth.uid())
  from public.arden_daily_scores s
  left join public.arden_ranking_profiles p on p.user_id = s.user_id
  where s.day = p_day
  order by s.score desc, s.seconds asc
  limit 20;
end;
$$;

revoke all on function public.submit_arden_daily(date, integer, integer, integer) from public, anon;
revoke all on function public.get_arden_daily(date) from public, anon;
grant execute on function public.submit_arden_daily(date, integer, integer, integer) to authenticated;
grant execute on function public.get_arden_daily(date) to authenticated;
