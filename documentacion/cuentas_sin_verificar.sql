-- Las fichas de usuario (public.usuarios) solo se crean cuando el correo esta verificado.
-- Las cuentas sin verificar se borran solas a los 10 minutos (pg_cron, cada minuto).
-- Ya ejecutado en Supabase el 4 de diciembre de 2026.

create or replace function public.crear_perfil_usuario()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.email_confirmed_at is null then
    return new;
  end if;
  insert into public.usuarios (id, email, nombre, curso, profesor)
  values (new.id, new.email, new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'curso',
          coalesce((new.raw_user_meta_data ->> 'profesor')::boolean, false))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.crear_perfil_usuario();

create extension if not exists pg_cron;

create or replace function public.borrar_cuentas_sin_verificar()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from public.usuarios u using auth.users a
   where a.id = u.id and a.email_confirmed_at is null
     and a.created_at < now() - interval '10 minutes'
     and a.created_at > timestamptz '2026-12-04 11:20:00+01';
  delete from auth.users
   where email_confirmed_at is null
     and created_at < now() - interval '10 minutes'
     and created_at > timestamptz '2026-12-04 11:20:00+01';
end;
$$;

select cron.schedule('borrar-cuentas-sin-verificar', '* * * * *', 'select public.borrar_cuentas_sin_verificar()');
