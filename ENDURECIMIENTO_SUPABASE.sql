-- ARDEN: EL LABERINTO ARCANO — v8 · Endurecimiento de la base de datos
-- Ejecutar en el SQL Editor de Supabase DESPUÉS de:
--   1) el script base de tablas (ARDEN_SUPABASE_SETUP.sql)
--   2) ACTUALIZACION_SUPABASE_ARDEN.sql
--   3) MENU_Y_RANKING_SUPABASE.sql
-- Es idempotente: se puede repetir. No borra cuentas, progreso ni estadísticas.
--
-- Qué corrige:
--   · Los jugadores ya NO pueden escribir directamente en player_progress ni borrar level_history
--     desde la API: antes podían ponerse "completed_levels = 999" y subir al ranking.
--   · Toda escritura pasa por funciones SECURITY DEFINER que validan los datos.
--   · Límites coherentes con las reglas del juego y un mínimo de tiempo por nivel.
--   · Las muertes no se pueden inflar llamando a la función en bucle.
--
-- LIMITACIÓN: sigue siendo un juego cliente. Un jugador técnico aún puede enviar valores
-- plausibles al RPC. Para una competición real hay que validar la partida en un servidor
-- de confianza (Edge Function). Este script eleva mucho el coste de hacer trampa, no lo elimina.

-- 1) Crear la fila de progreso sin dar permiso de INSERT directo.
create or replace function public.ensure_arden_progress()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid := auth.uid();
begin
 if v_user is null then raise exception 'Debes iniciar sesión'; end if;
 if not exists (select 1 from public.player_progress where user_id = v_user) then
  begin
   insert into public.player_progress (user_id) values (v_user);
  exception when unique_violation then
   null; -- otra pestaña la creó al mismo tiempo
  end;
 end if;
 return true;
end;
$$;

-- 2) Registrar un nivel completado con validación.
create or replace function public.complete_arden_level_stats(
 p_level integer,
 p_seconds integer,
 p_relics integer,
 p_chests integer,
 p_boss text,
 p_monsters integer,
 p_rooms integer
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_user uuid := auth.uid();
 v_level integer;
 v_updated timestamptz;
 v_max_relics integer;
begin
 if v_user is null then raise exception 'Debes iniciar sesión'; end if;
 if p_level is null or p_level not between 1 and 99999
    or p_seconds is null or p_seconds not between 20 and 604800
    or p_relics is null or p_chests is null or p_monsters is null or p_rooms is null
    or p_boss is null or p_boss not in ('golem','specter','mage') then
   raise exception 'Estadísticas inválidas';
 end if;
 -- Reliquias base del nivel (5 + hasta 8) más las de las salas secretas (2 cada una, máximo 3).
 v_max_relics := 5 + least(8, p_level - 1) + 6;
 -- Hay como máximo 15 cámaras por nivel; los monstruos incluyen invocaciones del cíclope.
 if p_relics not between 0 and v_max_relics
    or p_chests not between 0 and 15
    or p_rooms not between 0 and 15
    or p_monsters not between 0 and 400 then
   raise exception 'Estadísticas fuera de los límites del juego';
 end if;
 -- El jefe corresponde al nivel: golem, specter, mage en rotación.
 if p_boss <> (array['golem','specter','mage'])[((p_level - 1) % 3) + 1] then
   raise exception 'El jefe no corresponde al nivel';
 end if;

 select current_level, updated_at into v_level, v_updated
 from public.player_progress where user_id = v_user for update;
 if v_level is null then raise exception 'No existe el progreso del usuario'; end if;
 -- Reintento idempotente: si el nivel ya se registró, no se suma dos veces.
 if p_level = v_level - 1 and exists (
   select 1 from public.level_history where user_id = v_user and level_number = p_level
 ) then return v_level; end if;
 if p_level <> v_level then raise exception 'Nivel no corresponde al progreso'; end if;
 -- Freno contra envíos en ráfaga.
 if v_updated > now() - interval '5 seconds' then raise exception 'Espera unos segundos antes de guardar'; end if;

 insert into public.level_history
  (user_id, level_number, elapsed_seconds, relics, chests_opened, boss_type, monsters_defeated, rooms_cleared)
 values (v_user, p_level, p_seconds, p_relics, p_chests, p_boss, p_monsters, p_rooms);

 update public.player_progress
 set current_level = p_level + 1,
     completed_levels = p_level,
     total_relics = total_relics + p_relics,
     bosses_defeated = bosses_defeated + 1,
     monsters_defeated = monsters_defeated + p_monsters,
     rooms_cleared = rooms_cleared + p_rooms,
     best_time_seconds = least(coalesce(best_time_seconds, p_seconds), p_seconds),
     updated_at = now()
 where user_id = v_user;
 return p_level + 1;
end;
$$;

-- 3) Registrar una muerte, como máximo una cada 5 segundos.
create or replace function public.record_arden_death(p_level integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_user uuid := auth.uid();
 v_deaths integer;
begin
 if v_user is null then raise exception 'Debes iniciar sesión'; end if;
 update public.player_progress
 set total_deaths = total_deaths + 1, updated_at = now()
 where user_id = v_user and current_level = p_level
   and updated_at <= now() - interval '5 seconds'
 returning total_deaths into v_deaths;
 if v_deaths is null then
  select total_deaths into v_deaths from public.player_progress
  where user_id = v_user and current_level = p_level;
  if v_deaths is null then raise exception 'Nivel no válido'; end if;
 end if;
 return v_deaths;
end;
$$;

-- 4) Nueva partida: borra solo la aventura de la cuenta activa (con privilegios de la función).
create or replace function public.reset_arden_adventure()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
 if v_uid is null then raise exception 'Debes iniciar sesión'; end if;
 delete from public.level_history where user_id = v_uid;
 update public.player_progress
 set current_level = 1, completed_levels = 0, total_relics = 0, bosses_defeated = 0,
     total_deaths = 0, best_time_seconds = null, monsters_defeated = 0, rooms_cleared = 0,
     updated_at = now()
 where user_id = v_uid;
 if not found then raise exception 'No existe progreso para esta cuenta'; end if;
 return true;
end;
$$;

-- 5) Permisos: solo lectura directa; las escrituras pasan por las funciones anteriores.
revoke insert, update, delete on public.player_progress from authenticated, anon;
revoke insert, update, delete on public.level_history from authenticated, anon;
grant select on public.player_progress to authenticated;
grant select on public.level_history to authenticated;
drop policy if exists arden_history_delete_own on public.level_history;

revoke all on function public.ensure_arden_progress() from public, anon;
revoke all on function public.complete_arden_level_stats(integer,integer,integer,integer,text,integer,integer) from public, anon;
revoke all on function public.record_arden_death(integer) from public, anon;
revoke all on function public.reset_arden_adventure() from public, anon;
grant execute on function public.ensure_arden_progress() to authenticated;
grant execute on function public.complete_arden_level_stats(integer,integer,integer,integer,text,integer,integer) to authenticated;
grant execute on function public.record_arden_death(integer) to authenticated;
grant execute on function public.reset_arden_adventure() to authenticated;

-- Comprobación: debe listar las cuatro funciones.
select routine_name, security_type from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('ensure_arden_progress','complete_arden_level_stats','record_arden_death','reset_arden_adventure')
order by routine_name;

-- REVERTIR (solo si algo falla y necesitas volver al comportamiento anterior):
--   grant insert, update on public.player_progress to authenticated;
--   grant insert on public.level_history to authenticated;
