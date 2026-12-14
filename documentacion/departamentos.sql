-- Departamentos del registro de profesores, editables desde el panel de administracion.
-- Ejecutar una vez en Supabase, en SQL Editor.

create table if not exists public.departamentos (
    nombre     text primary key check (char_length(nombre) between 1 and 60),
    created_at timestamptz not null default now()
);

alter table public.departamentos enable row level security;

-- Cualquiera puede ver la lista (la necesita el formulario de registro)
drop policy if exists "departamentos_ver" on public.departamentos;
create policy "departamentos_ver" on public.departamentos
    for select to anon, authenticated using (true);

-- Solo los administradores anaden y borran
drop policy if exists "departamentos_admin_crear" on public.departamentos;
create policy "departamentos_admin_crear" on public.departamentos
    for insert to authenticated
    with check (exists (select 1 from public.usuarios u where u.id = auth.uid() and u.administrador));

drop policy if exists "departamentos_admin_borrar" on public.departamentos;
create policy "departamentos_admin_borrar" on public.departamentos
    for delete to authenticated
    using (exists (select 1 from public.usuarios u where u.id = auth.uid() and u.administrador));

insert into public.departamentos (nombre) values
    ('Informática'), ('Lengua'), ('Educación Física'), ('Dibujo'), ('Música'), ('Religión'),
    ('Cultura Clásica'), ('Geografía'), ('Tecnología'), ('Inglés'), ('Matemáticas'),
    ('Física y Química'), ('Biología'), ('Filosofía')
on conflict (nombre) do nothing;
