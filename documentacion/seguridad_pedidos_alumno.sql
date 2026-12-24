-- Que un alumno no pueda saltarse la web y crear pedidos ya pagados, a otro precio o meter bolas en uno entregado.
-- No depende de las campañas. Vale con la web de antes y con la nueva. Se puede ejecutar mas de una vez.
begin;

create or replace function public.pedido_nuevo_limpio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is not null and not public.es_admin() then
        new.pagado := false;
    end if;
    return new;
end;
$$;
drop trigger if exists pedidos_nuevo_limpio on public.pedidos;
create trigger pedidos_nuevo_limpio before insert on public.pedidos
    for each row execute function public.pedido_nuevo_limpio();

-- El precio sale siempre del producto y ninguna linea nace pagada, hecha ni empaquetada
create or replace function public.linea_nueva_limpia()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is null or public.es_admin() then
        return new;
    end if;
    if not exists (select 1 from public.pedidos where id = new.pedido_id and user_id = auth.uid() and estado = 'Pendiente') then
        raise exception 'Este pedido ya no se puede cambiar';
    end if;
    select precio into new.precio_unitario from public.productos where id = new.producto_id and not oculto and not deshabilitado;
    if not found then
        raise exception 'Este producto no está disponible';
    end if;
    new.pagadas := 0;
    new.hechas := 0;
    new.empaquetadas := 0;
    return new;
end;
$$;
drop trigger if exists detalles_linea_limpia on public.detalles_pedido;
create trigger detalles_linea_limpia before insert on public.detalles_pedido
    for each row execute function public.linea_nueva_limpia();

-- El total de lo que mete un alumno es la suma de sus lineas
create or replace function public.total_de_alumno()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is not null and not public.es_admin() then
        update public.pedidos
           set total = (select coalesce(sum(precio_unitario * coalesce(cantidad, 1)), 0) from public.detalles_pedido where pedido_id = new.pedido_id)
         where id = new.pedido_id;
    end if;
    return null;
end;
$$;
drop trigger if exists detalles_total_alumno on public.detalles_pedido;
create trigger detalles_total_alumno after insert on public.detalles_pedido
    for each row execute function public.total_de_alumno();

commit;
