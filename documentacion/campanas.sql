-- Campañas: cada temporada (Navidad 2026, San Valentín 2027...) tiene sus pedidos, su hoja de gastos y sus productos.
-- No borra nada. Todo lo que hay ahora pasa a la campaña Navidad 2026, que sigue siendo la de la tienda.
-- Ejecutar una vez en Supabase, en SQL Editor, ANTES de subir la web nueva. Si se ejecuta dos veces no pasa nada.

begin;

-- ---------- 1. Las campañas ----------
create table if not exists public.campanas (
    id         bigint generated always as identity primary key,
    nombre     text not null check (char_length(btrim(nombre)) between 3 and 40),
    tema       text not null default 'normal' check (tema in ('normal', 'navidad', 'sanvalentin')),
    pestana    text not null,                     -- pestaña del Excel de Google donde van sus pedidos
    mensaje    text not null default '',          -- mensaje de la portada, se guarda aquí mientras no está en la tienda
    activa     boolean not null default false,    -- la que se ve en la tienda
    abierta_en timestamptz,                       -- vacío: en preparación, los alumnos todavía no la ven
    creada_en  timestamptz not null default now()
);
create unique index if not exists campanas_una_activa on public.campanas (activa) where activa;
create unique index if not exists campanas_nombre_unico on public.campanas (lower(btrim(nombre)));
create unique index if not exists campanas_pestana_unica on public.campanas (lower(pestana));

insert into public.campanas (nombre, tema, pestana, activa, abierta_en)
select 'Navidad 2026', coalesce((select valor from public.configuracion where clave = 'tema'), 'navidad'), 'Hoja 1', true,
       coalesce((select min(created_at) from public.pedidos), now())
 where not exists (select 1 from public.campanas);

create or replace function public.campana_activa()
returns bigint language sql stable security definer set search_path = public as $$
    select id from public.campanas where activa;
$$;

alter table public.campanas enable row level security;
drop policy if exists "campanas: ver abiertas" on public.campanas;
create policy "campanas: ver abiertas" on public.campanas for select to anon, authenticated using (abierta_en is not null);
drop policy if exists "campanas: admin gestiona" on public.campanas;
create policy "campanas: admin gestiona" on public.campanas for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------- 2. Cada pedido y cada producto es de una campaña ----------
alter table public.pedidos add column if not exists campana_id bigint references public.campanas(id);
update public.pedidos set campana_id = public.campana_activa() where campana_id is null;
create index if not exists pedidos_campana on public.pedidos (campana_id);

-- El curso que tenía la persona. Vacío: se usa el de su cuenta. Ver el apartado 5.
alter table public.pedidos add column if not exists curso text;

-- Un pedido nuevo va siempre a la campaña de la tienda, diga lo que diga quien lo manda
create or replace function public.poner_campana_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is null and new.campana_id is not null then
        return new;
    end if;
    new.curso := null;
    new.campana_id := public.campana_activa();
    if new.campana_id is null then
        raise exception 'No hay ninguna campaña abierta';
    end if;
    return new;
end;
$$;
drop trigger if exists pedidos_poner_campana on public.pedidos;
create trigger pedidos_poner_campana before insert on public.pedidos
    for each row execute function public.poner_campana_pedido();
alter table public.pedidos alter column campana_id set not null;

-- Las bolas de un pedido son siempre productos de su misma campaña
create or replace function public.misma_campana()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if (select campana_id from public.productos where id = new.producto_id) is distinct from (select campana_id from public.pedidos where id = new.pedido_id) then
        raise exception 'Ese producto es de otra campaña';
    end if;
    return new;
end;
$$;

alter table public.productos add column if not exists campana_id bigint references public.campanas(id);
update public.productos set campana_id = public.campana_activa() where campana_id is null;
alter table public.productos alter column campana_id set default public.campana_activa();
alter table public.productos alter column campana_id set not null;
drop trigger if exists detalles_misma_campana on public.detalles_pedido;
create trigger detalles_misma_campana before insert or update of producto_id on public.detalles_pedido
    for each row execute function public.misma_campana();

-- Lo que se prepara para una campaña sin abrir solo lo ve el admin
drop policy if exists "productos: nada sin abrir (visitas)" on public.productos;
create policy "productos: nada sin abrir (visitas)" on public.productos as restrictive for select to anon
    using (exists (select 1 from public.campanas c where c.id = campana_id and c.abierta_en is not null));
drop policy if exists "productos: nada sin abrir (cuentas)" on public.productos;
create policy "productos: nada sin abrir (cuentas)" on public.productos as restrictive for select to authenticated
    using (exists (select 1 from public.campanas c where c.id = campana_id and c.abierta_en is not null) or public.es_admin());
drop policy if exists "modelos: los de productos que se ven" on public.modelos;
create policy "modelos: los de productos que se ven" on public.modelos as restrictive for select to anon, authenticated
    using (exists (select 1 from public.productos p where p.id = producto_id));

-- ---------- 3. Lo que cuesta hacer cada figura. Aparte de productos para que solo lo vea el admin ----------
create table if not exists public.costes_producto (
    producto_id uuid primary key references public.productos(id) on delete cascade,
    coste       numeric not null check (coste >= 0 and coste <= 1000)
);
alter table public.costes_producto enable row level security;
drop policy if exists "costes: solo admin" on public.costes_producto;
create policy "costes: solo admin" on public.costes_producto for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Los costes de Navidad, los mismos que ya usaba la hoja de gastos
insert into public.costes_producto (producto_id, coste)
select p.id, c.coste
  from public.productos p
  join (values ('reno', 0.18), ('estrella', 0.16), ('rbol', 0.14), ('galleta', 0.16), ('oso', 0.19), ('calcet', 0.19)) as c(clave, coste)
    on lower(p.nombre) like '%' || c.clave || '%'
 where p.campana_id = (select id from public.campanas where pestana = 'Hoja 1')
on conflict (producto_id) do nothing;

-- ---------- 4. Abrir, copiar y borrar ----------
-- Pone una campaña en la tienda: cambian los productos, el tema y el mensaje de la portada.
-- La que estaba pasa a antiguas con todo guardado. Se vacían los carritos, que tenían cosas de la otra.
create or replace function public.abrir_campana(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare
    v_nueva public.campanas;
begin
    if not public.es_admin() then
        raise exception 'Solo administradores';
    end if;
    select * into v_nueva from public.campanas where id = p_id for update;
    if not found then
        raise exception 'Esa campaña no existe';
    end if;
    if v_nueva.activa then
        return true;
    end if;
    if not exists (select 1 from public.productos where campana_id = p_id and not oculto) then
        raise exception 'Añade al menos un producto antes de abrirla';
    end if;
    update public.campanas
       set activa = false, mensaje = coalesce((select m.mensaje from public.mensajes_admin m where m.id = 1), '')
     where activa;
    update public.campanas set activa = true, abierta_en = coalesce(abierta_en, now()) where id = p_id;
    update public.mensajes_admin set mensaje = v_nueva.mensaje where id = 1;
    update public.avisos set activo = false where activo;
    insert into public.configuracion (clave, valor) values ('tema', v_nueva.tema)
        on conflict (clave) do update set valor = excluded.valor;
    delete from public.carrito c using public.productos p where p.id = c.producto_id and p.campana_id <> p_id;
    return true;
end;
$$;

-- Copia productos de una campaña a otra, con sus modelos y su coste. Los originales no se tocan.
create or replace function public.copiar_productos(p_ids uuid[], p_campana bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare
    v_prod public.productos;
    v_id uuid;
    v_total integer := 0;
begin
    if not public.es_admin() then
        raise exception 'Solo administradores';
    end if;
    if not exists (select 1 from public.campanas where id = p_campana) then
        raise exception 'Esa campaña no existe';
    end if;
    for v_prod in select * from public.productos where id = any(p_ids) order by created_at loop
        v_id := gen_random_uuid();
        insert into public.productos
        select (jsonb_populate_record(v_prod, jsonb_build_object('id', v_id, 'campana_id', p_campana, 'created_at', clock_timestamp()))).*;
        insert into public.modelos (producto_id, nombre, imagen, created_at)
        select v_id, nombre, imagen, clock_timestamp() from public.modelos where producto_id = v_prod.id order by created_at;
        insert into public.costes_producto (producto_id, coste)
        select v_id, coste from public.costes_producto where producto_id = v_prod.id;
        v_total := v_total + 1;
    end loop;
    return v_total;
end;
$$;

-- Borra una campaña que nunca se ha abierto, con los productos que se le hubieran puesto
create or replace function public.borrar_campana(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
    if not public.es_admin() then
        raise exception 'Solo administradores';
    end if;
    if exists (select 1 from public.campanas where id = p_id and abierta_en is not null) then
        raise exception 'Solo se puede borrar una campaña que no se ha abierto';
    end if;
    delete from public.productos where campana_id = p_id;
    delete from public.campanas where id = p_id;
    return true;
end;
$$;

-- Recuento de cada campaña para la página del panel. Los cancelados no cuentan.
create or replace function public.resumen_campanas()
returns json language sql stable security definer set search_path = public as $$
    select case when not public.es_admin() then '[]'::json else coalesce((
        select json_agg(x order by x.activa desc, (x.abierta_en is null) desc, x.abierta_en desc, x.id desc) from (
            select c.id, c.nombre, c.tema, c.pestana, c.activa, c.abierta_en, c.creada_en,
                   (select count(*) from public.productos p where p.campana_id = c.id) as productos,
                   (select count(*) from public.productos p where p.campana_id = c.id and not p.oculto) as productos_visibles,
                   (select count(*) from public.productos p where p.campana_id = c.id and not exists (select 1 from public.costes_producto k where k.producto_id = p.id)) as sin_coste,
                   (select count(*) from public.pedidos o where o.campana_id = c.id and o.estado <> 'Cancelado') as pedidos,
                   (select coalesce(sum(d.cantidad), 0) from public.detalles_pedido d join public.pedidos o on o.id = d.pedido_id where o.campana_id = c.id and o.estado <> 'Cancelado') as figuras,
                   (select coalesce(sum(o.total), 0) from public.pedidos o where o.campana_id = c.id and o.estado <> 'Cancelado' and o.pagado) as cobrado,
                   (select coalesce(sum(o.total), 0) from public.pedidos o where o.campana_id = c.id and o.estado <> 'Cancelado' and not o.pagado) as por_cobrar
              from public.campanas c) x), '[]'::json) end;
$$;

-- Permisos escritos uno a uno, por si el proyecto no los da solos a las tablas nuevas
grant select on public.campanas to anon;
grant select, insert, update, delete on public.campanas, public.costes_producto to authenticated;
grant all on public.campanas, public.costes_producto to service_role;
grant execute on function public.campana_activa() to anon, authenticated, service_role;
revoke execute on function public.abrir_campana(bigint), public.copiar_productos(uuid[], bigint), public.borrar_campana(bigint), public.resumen_campanas() from public, anon;
grant execute on function public.abrir_campana(bigint), public.copiar_productos(uuid[], bigint), public.borrar_campana(bigint), public.resumen_campanas() to authenticated;

-- ---------- 5. Que lo antiguo no cambie ----------
-- Si una persona se cambia de curso, sus pedidos de campañas antiguas se quedan con el curso que tenía.
create or replace function public.guardar_curso_antiguo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() = old.id and new.curso is distinct from old.curso then
        update public.pedidos set curso = old.curso
         where user_id = old.id and curso is null and campana_id <> public.campana_activa();
    end if;
    return new;
end;
$$;
drop trigger if exists usuarios_guardar_curso_antiguo on public.usuarios;
create trigger usuarios_guardar_curso_antiguo after update of curso on public.usuarios
    for each row execute function public.guardar_curso_antiguo();

notify pgrst, 'reload schema';
commit;
