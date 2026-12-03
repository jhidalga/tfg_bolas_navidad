-- Casillas por adorno: cada adorno de un pedido tiene Pagado, Hecho (hechas) y Empaquetado.
-- El pedido queda pagado solo si todos sus adornos estan pagados.
-- Ejecutar una vez en Supabase, en SQL Editor, ANTES de subir la web nueva.

alter table public.detalles_pedido add column if not exists pagadas integer not null default 0;
alter table public.detalles_pedido add column if not exists empaquetadas integer not null default 0;

-- Lo que ya estaba marcado se conserva: pedidos pagados, y pedidos entregados (ya empaquetados)
update public.detalles_pedido d
   set pagadas = coalesce(d.cantidad, 1)
  from public.pedidos p
 where p.id = d.pedido_id and p.pagado and p.estado <> 'Cancelado' and d.pagadas = 0;

update public.detalles_pedido d
   set empaquetadas = coalesce(d.cantidad, 1)
  from public.pedidos p
 where p.id = d.pedido_id and p.estado = 'Entregado' and d.empaquetadas = 0;

-- El servidor puede cambiar el pagado de un pedido al sincronizarlo con sus adornos
create or replace function public.solo_admin_cambia_pagado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if new.pagado is distinct from old.pagado
       and auth.uid() is not null
       and coalesce(current_setting('app.sync_pagado', true), '') <> '1'
       and not exists (select 1 from public.usuarios u where u.id = auth.uid() and u.administrador) then
        raise exception 'Solo un administrador puede cambiar el pago';
    end if;
    return new;
end;
$$;

-- El pedido esta pagado si tiene adornos y todos estan pagados. Se recalcula al añadir, cambiar o quitar un adorno.
create or replace function public.sincronizar_pagado_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
declare
    v_pedido uuid;
    v_todo boolean;
begin
    v_pedido := coalesce(new.pedido_id, old.pedido_id);
    select coalesce(bool_and(coalesce(pagadas, 0) >= coalesce(cantidad, 1)), false) into v_todo
      from public.detalles_pedido where pedido_id = v_pedido;
    perform set_config('app.sync_pagado', '1', true);
    update public.pedidos set pagado = v_todo
     where id = v_pedido and estado <> 'Cancelado' and pagado is distinct from v_todo;
    perform set_config('app.sync_pagado', '', true);
    return null;
end;
$$;

drop trigger if exists detalles_sincroniza_pagado on public.detalles_pedido;
create trigger detalles_sincroniza_pagado after insert or update or delete on public.detalles_pedido
    for each row execute function public.sincronizar_pagado_pedido();

-- El alumno no puede anular un pedido con algun adorno pagado, hecho o empaquetado
create or replace function public.anular_pedido(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
    cambiadas integer;
begin
    update public.pedidos
       set estado = 'Cancelado'
     where id = p_id and user_id = auth.uid() and estado = 'Pendiente' and not pagado
       and not exists (select 1 from public.detalles_pedido d
                        where d.pedido_id = p_id
                          and (coalesce(d.pagadas, 0) > 0 or coalesce(d.hechas, 0) > 0 or coalesce(d.empaquetadas, 0) > 0));
    get diagnostics cambiadas = row_count;
    return cambiadas > 0;
end;
$$;

-- El alumno solo puede quitar adornos que no esten pagados, hechos ni empaquetados
create or replace function public.quitar_bola_pedido(p_pedido uuid, p_detalle text)
returns text language plpgsql security definer set search_path = public as $$
declare
    quedan integer;
begin
    if not exists (select 1 from public.pedidos where id = p_pedido and user_id = auth.uid() and estado = 'Pendiente') then
        return 'no';
    end if;
    if exists (select 1 from public.detalles_pedido
                where pedido_id = p_pedido and id::text = p_detalle
                  and (coalesce(pagadas, 0) > 0 or coalesce(hechas, 0) > 0 or coalesce(empaquetadas, 0) > 0)) then
        return 'no';
    end if;
    if exists (select 1 from public.detalles_pedido where pedido_id = p_pedido and id::text = p_detalle and coalesce(cantidad, 1) > 1) then
        update public.detalles_pedido set cantidad = cantidad - 1 where pedido_id = p_pedido and id::text = p_detalle;
    else
        delete from public.detalles_pedido where pedido_id = p_pedido and id::text = p_detalle;
        if not found then
            return 'no';
        end if;
    end if;
    select count(*) into quedan from public.detalles_pedido where pedido_id = p_pedido;
    if quedan = 0 then
        update public.pedidos set estado = 'Cancelado' where id = p_pedido;
        return 'cancelado';
    end if;
    update public.pedidos
       set total = (select coalesce(sum(precio_unitario * coalesce(cantidad, 1)), 0) from public.detalles_pedido where pedido_id = p_pedido)
     where id = p_pedido;
    return 'ok';
end;
$$;
