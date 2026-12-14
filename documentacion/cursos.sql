-- Cursos del registro de alumnos, editables desde el panel de administracion.
-- Ejecutar una vez en Supabase, en SQL Editor.

create table if not exists public.cursos (
    etapa  text not null check (char_length(etapa)  between 1 and 40),
    nombre text not null check (char_length(nombre) between 1 and 60),
    orden  bigint generated always as identity,
    primary key (etapa, nombre)
);

alter table public.cursos enable row level security;

drop policy if exists "cursos_ver" on public.cursos;
create policy "cursos_ver" on public.cursos
    for select to anon, authenticated using (true);

drop policy if exists "cursos_admin_crear" on public.cursos;
create policy "cursos_admin_crear" on public.cursos
    for insert to authenticated
    with check (exists (select 1 from public.usuarios u where u.id = auth.uid() and u.administrador));

drop policy if exists "cursos_admin_borrar" on public.cursos;
create policy "cursos_admin_borrar" on public.cursos
    for delete to authenticated
    using (exists (select 1 from public.usuarios u where u.id = auth.uid() and u.administrador));

insert into public.cursos (etapa, nombre)
select 'ESO', n || 'º ESO ' || l from generate_series(1,4) n, unnest(array['A','B','C','D']) l
union all
select 'Bachillerato', n || 'º Bach ' || l from generate_series(1,2) n, unnest(array['A','B']) l
union all values ('SMR','1º SMR'), ('SMR','2º SMR'), ('DAM','1º DAM'), ('DAM','2º DAM')
on conflict do nothing;
