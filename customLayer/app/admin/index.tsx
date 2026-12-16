import { etiquetaPedido } from '../../lib/etiquetaPedido';
import { View, Text, Pressable, ScrollView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import DropDownPicker from 'react-native-dropdown-picker';
import { styles as estilosEscritorio } from '../../styles/adminPedidos/adminPedidos.styles';
import { styles as estilosMovil } from '../../styles/adminPedidos/adminPedidos.styles.movil';
import { useEstilos } from '../../lib/responsive';
import FontAwesome5 from '@expo/vector-icons/build/FontAwesome5';
import { Entypo, FontAwesome, Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { euros, fechaCorta, plural } from '../../lib/formato';
import { useConfirmar } from '../../componentes/confirmar';
import Tutorial from '../../componentes/tutorial';
import { traducirError } from '../../lib/errores';
import { aEnlace } from '../../lib/enlace';
import { useFiltroGuardado, useEsPrimeraVez } from '../../lib/filtroGuardado';

/**
 * Pantalla principal del panel de administración para la gestión de pedidos.
 * Permite a los administradores visualizar todos los pedidos del sistema, 
 * filtrarlos por estado y curso, cambiar su estado de preparación, 
 * eliminarlos en lote y exportar una hoja de fabricación en formato CSV.
 * * @returns Componente que renderiza el gestor de pedidos completo.
 */
export default function ListaPedidosAdmin() {
    const styles = useEstilos(estilosEscritorio, estilosMovil);
    const router = useRouter();
    const [pedidos, setPedidos] = useState<any[]>([]);
    
    const [openEstado, setOpenEstado] = useState(false);
    const [filtroEstado, setFiltroEstado] = useFiltroGuardado<string[]>('pedidos.estado', []);
    const [itemsEstado, setItemsEstado] = useState([
        { label: 'Pendiente', value: 'Pendiente' },
        { label: 'Completado', value: 'Completado' },
        { label: 'Entregado', value: 'Entregado' },
        { label: 'Cancelado', value: 'Cancelado' }
    ]);

    const [openPago, setOpenPago] = useState(false);
    const [filtroPago, setFiltroPago] = useFiltroGuardado<string[]>('pedidos.pago', []);
    const [itemsPago, setItemsPago] = useState([
        { label: 'Pagados', value: 'pagados' },
        { label: 'Sin pagar', value: 'sin_pagar' }
    ]);

    const [openEmpaq, setOpenEmpaq] = useState(false);
    const [filtroEmpaq, setFiltroEmpaq] = useFiltroGuardado<string[]>('pedidos.empaq', []);
    const [itemsEmpaq, setItemsEmpaq] = useState([
        { label: 'Pendientes de empaquetar', value: 'sin_empaquetar' },
        { label: 'Empaquetados', value: 'empaquetados' }
    ]);

    const [openCurso, setOpenCurso] = useState(false);
    const [filtroCurso, setFiltroCurso] = useFiltroGuardado<string[]>('pedidos.curso', []);
    const [itemsCurso, setItemsCurso] = useState<{ label: string, value: string }[]>([]);

    const [paginaActual, setPaginaActual] = useFiltroGuardado('pedidos.pagina', 1);
    const itemsPorPagina = 12;

    const [modoEliminar, setModoEliminar] = useState(false);
    const { confirmar, dialogo } = useConfirmar();
    const [seleccionados, setSeleccionados] = useState<string[]>([]);

    useEffect(() => {
        cargarPedidos();
        // Refresca la lista sola cada 30 segundos para ver pedidos nuevos
        const temporizador = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            cargarPedidos();
        }, 30000);
        return () => clearInterval(temporizador);
    }, []);

    const primeraVez = useEsPrimeraVez();
    useEffect(() => {
        if (primeraVez.current) return;
        setPaginaActual(1);
    }, [filtroEstado, filtroCurso, filtroPago, filtroEmpaq]);

    /**
     * Obtiene la lista completa de pedidos desde la API para el panel de administración.
     * También extrae dinámicamente los cursos únicos de los usuarios que han hecho pedidos 
     * para rellenar el menú desplegable de filtrado por curso.
     */
    const cargarPedidos = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        try {
            const respuesta = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/pedidos`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${session.access_token}` }
            });
            if (respuesta.ok) {
                const datos = await respuesta.json();
                setPedidos(datos);
                const todosLosCursos = datos.map((p: any) => p.usuarios?.curso || "Desconocido");
                const cursosUnicos = Array.from(new Set(todosLosCursos)) as string[];
                const opcionesCurso = cursosUnicos.map(curso => ({
                    label: curso,
                    value: curso
                }));
                opcionesCurso.sort((a, b) => a.label.localeCompare(b.label));
                setItemsCurso(opcionesCurso);
            }
        } catch (error) {
            console.error(error);
        }
    };

    /**
     * Actualiza el estado de preparación o entrega de un pedido específico.
     * * @param id - Identificador del pedido.
     * @param nuevoEstado - El nuevo estado a asignar (ej. 'Completado').
     */
    const cambiarEstado = async (id: string, nuevoEstado: string) => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        try {
            const respuesta = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/pedidos/${id}/estado`, {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${session.access_token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ estado: nuevoEstado })
            });
            if (respuesta.ok) {
                setPedidos(prevPedidos =>
                    prevPedidos.map(p => p.id === id ? { ...p, estado: nuevoEstado } : p)
                );
            }
        } catch (error) {
            console.error(error);
        }
    };

    const sinEmpaquetar = (pedido: any) => (pedido.detalles_pedido || []).reduce((t: number, d: any) => t + Math.max(0, (d.cantidad || 1) - (d.empaquetadas || 0)), 0);
    // Empaqueta o desempaqueta todos los adornos del pedido. Se ve al momento y vuelve atrás si falla.
    const cambiarEmpaquetado = async (pedido: any) => {
        const marcar = sinEmpaquetar(pedido) > 0;
        const antes = pedido.detalles_pedido;
        const poner = (dets: any[]) => setPedidos(prev => prev.map(p => p.id === pedido.id ? { ...p, detalles_pedido: dets } : p));
        poner((antes || []).map((d: any) => ({ ...d, empaquetadas: marcar ? (d.cantidad || 1) : 0 })));
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/pedidos/${pedido.id}/empaquetado`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ empaquetado: marcar })
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                poner(antes);
                Toast.show({ type: 'error', text1: traducirError(d.detail, 'No se pudo guardar') });
            }
        } catch {
            poner(antes);
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };

    // Marca o desmarca un pedido como pagado. Se ve al momento y vuelve atrás si falla.
    const cambiarPago = async (pedido: any) => {
        const nuevo = !pedido.pagado;
        const poner = (v: boolean) => setPedidos(prev => prev.map(p => p.id === pedido.id ? { ...p, pagado: v } : p));
        poner(nuevo);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/pedidos/${pedido.id}/pagado`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ pagado: nuevo })
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                poner(!nuevo);
                Toast.show({ type: 'error', text1: traducirError(d.detail, 'No se pudo guardar el pago') });
            }
        } catch {
            poner(!nuevo);
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };

    /**
     * Alterna la selección de un pedido para su eliminación múltiple (batch delete).
     * * @param id - Identificador del pedido a seleccionar o deseleccionar.
     */
    const seleccionarEliminar = (id: string) => {
        setSeleccionados(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    /**
     * Ejecuta la eliminación concurrente de todos los pedidos seleccionados 
     * en el "modo eliminación" comunicándose con la API.
     */
    const borrarPedidosSeleccionados = async () => {
        if (seleccionados.length === 0) return;
        if (!(await confirmar(`¿Eliminar ${plural(seleccionados.length, 'pedido', 'pedidos')}? No se puede deshacer.`, 'Eliminar'))) return;
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        
        try {
            const promesas = seleccionados.map(id => 
                fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/pedidos/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${session.access_token}` }
                })
            );
            
            await Promise.all(promesas);
            
            setPedidos(prev => prev.filter(p => !seleccionados.includes(p.id)));
            setSeleccionados([]);
            setModoEliminar(false);
        } catch (error) {
            console.error(error);
        }
    };

    /**
     * Filtra la lista de pedidos en memoria basándose en los estados 
     * y cursos seleccionados en los menús desplegables.
     */
    // Número de pedido de cada persona: 1 el más antiguo, 2 el siguiente...
    const numerosPedido = useMemo(() => {
        const resultado: Record<string, number> = {};
        const contador: Record<string, number> = {};
        [...pedidos].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).forEach(p => {
            const clave = p.user_id || p.usuarios?.nombre || p.id;
            contador[clave] = (contador[clave] || 0) + 1;
            resultado[p.id] = contador[clave];
        });
        return resultado;
    }, [pedidos]);

    const pedidosFiltrados = useMemo(() => {
        return pedidos.filter(pedido => {
            const coincideEstado = filtroEstado.length === 0 || filtroEstado.includes(pedido.estado);
            const cursoUsuario = pedido.usuarios?.curso || "Desconocido";
            const coincideCurso = filtroCurso.length === 0 || filtroCurso.includes(cursoUsuario);
            const coincidePago = filtroPago.length === 0 || filtroPago.includes(pedido.pagado ? 'pagados' : 'sin_pagar');
            const empaquetado = pedido.estado !== 'Cancelado' && sinEmpaquetar(pedido) === 0;
            const coincideEmpaq = filtroEmpaq.length === 0 || (pedido.estado !== 'Cancelado' && filtroEmpaq.includes(empaquetado ? 'empaquetados' : 'sin_empaquetar'));
            return coincideEstado && coincideCurso && coincidePago && coincideEmpaq;
        });
    }, [pedidos, filtroEstado, filtroCurso, filtroPago, filtroEmpaq]);

    const totalPaginas = Math.ceil(pedidosFiltrados.length / itemsPorPagina);
    const pedidosPaginados = pedidosFiltrados.slice(
        (paginaActual - 1) * itemsPorPagina, 
        paginaActual * itemsPorPagina
    );

    /**
     * Devuelve los estilos visuales del badge correspondientes al estado del pedido.
     * * @param estado - Estado del pedido.
     * @returns Objeto con las clases CSS/estilos para el fondo y el texto.
     */
    const getEstilosBadge = (estado: string) => {
        switch (estado) {
            case 'Cancelado': return { bg: styles.bgRojo, txt: styles.txtRojo };
            case 'Completado': return { bg: styles.bgAzul, txt: styles.txtAzul };
            case 'Entregado': return { bg: styles.bgVerde, txt: styles.txtVerde };
            default: return { bg: styles.bgAmbar, txt: styles.txtAmbar };
        }
    };

    /**
     * Genera un archivo CSV ("hoja de fabricación") con los detalles de todos los 
     * pedidos actualmente filtrados en la vista. 
     * Gestiona la descarga directa en la web o la interfaz de compartir nativa en móviles.
     */
    // Manda a la hoja de cálculo los pedidos que ya existían. Los que ya están solo se actualizan.
    const enviarAlExcel = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const respuesta = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/hoja/sincronizar`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${session?.access_token}` },
            });
            if (!respuesta.ok) throw new Error('fallo');
            const datos = await respuesta.json();
            Toast.show({ type: 'success', text1: 'Enviando al Excel', text2: `${plural(datos.pedidos, 'pedido', 'pedidos')}. Tarda unos segundos.` });
        } catch {
            Toast.show({ type: 'error', text1: 'No se pudo enviar al Excel' });
        }
    };

    const exportarCSV = async () => {
        const cabeceras = "Producto,Modelo,Personalización (Nombre),Color,Cantidad,Cliente,Curso,Estado \n";
        
        let filas = "";
        pedidosFiltrados.forEach(p => {
            const cliente = p.usuarios?.nombre || "Desconocido";
            const curso = p.usuarios?.curso || "Desconocido";
            const estado = p.estado;

            if (p.detalles_pedido && p.detalles_pedido.length > 0) {
                p.detalles_pedido.forEach((detalle: any) => {
                    const producto = detalle.productos?.nombre || "Desconocido";
                    const modelo = detalle.modelo || "Base";
                    const color = detalle.color || "-";
                    const personalizacion = detalle.personalizacion === 'Sin texto' ? '' : detalle.personalizacion;
                    const cantidad = detalle.cantidad || 1;
                    filas += `"${producto}","${modelo}","${personalizacion}","${color}","${cantidad}","${cliente}","${curso}","${estado}"\n`;
                });
            }
        });

        const contenidoCSV = cabeceras + filas;

        try {
            if (Platform.OS === 'web') {
                const blob = new Blob([contenidoCSV], { type: 'text/csv;charset=utf-8;' });
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.setAttribute('download', 'hoja_fabricacion.csv');
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } else {
                const dir = (FileSystem as any).documentDirectory || '';
                const uri = dir + 'hoja_fabricacion.csv';
                
                await (FileSystem as any).writeAsStringAsync(uri, contenidoCSV);
                
                if (await (Sharing as any).isAvailableAsync()) {
                    await (Sharing as any).shareAsync(uri);
                } else {
                    Toast.show({ type: 'error', text1: 'No se puede compartir en este dispositivo' });
                }
            }
        } catch (error) {
            console.error("Error al exportar:", error);
            Toast.show({ type: 'error', text1: 'Hubo un error al exportar los datos.' });
        }
    };

    return (
        <View style={styles.contenedorPantalla}>
            {dialogo}
            <Tutorial prefijo="tutorial_admin" texto="Ver tutorial del panel" admin />
            <View style={styles.cabeceraPrincipal}>
                <Text style={styles.tituloHeader}>Gestión de Pedidos</Text>
                
                <View style={styles.contenedorAccionesHeader}>
                    {!modoEliminar ? (
                        <>
                            <Pressable style={styles.btnExportar} {...aEnlace('/admin/impresion', () => router.push('/admin/impresion' as any))}>
                                <Text style={styles.txtBtnExportar}><FontAwesome5 name="print" size={14} color="white" /> Cola de impresión</Text>
                            </Pressable>
                            <Pressable style={styles.btnExportar} {...aEnlace('/admin/incidencias', () => router.push('/admin/incidencias' as any))}>
                                <Text style={styles.txtBtnExportar}><FontAwesome5 name="user-lock" size={14} color="white" /> Incidencias</Text>
                            </Pressable>
                            <Pressable style={styles.btnExportar} onPress={enviarAlExcel}>
                                <Text style={styles.txtBtnExportar}><FontAwesome5 name="file-excel" size={14} color="white" /> Enviar al Excel</Text>
                            </Pressable>
                            <Pressable style={styles.btnExportar} onPress={exportarCSV}>
                                <Text style={styles.txtBtnExportar}><Entypo name="export" size={16} color="white" /> Exportar</Text>
                            </Pressable>
                            <Pressable style={styles.btnBorrarModo} onPress={() => setModoEliminar(true)}>
                                <Text style={styles.txtBtnExportar}><FontAwesome5 name="trash" size={14} color="white" /> Borrar</Text>
                            </Pressable>
                        </>
                    ) : (
                        <>
                            <Pressable style={styles.btnCancelarModo} onPress={() => { setModoEliminar(false); setSeleccionados([]); }}>
                                <Text style={styles.txtBtnCancelarModo}>Cancelar</Text>
                            </Pressable>
                            <Pressable 
                                style={[styles.btnConfirmarBorrar, seleccionados.length === 0 && { opacity: 0.5 }]} 
                                disabled={seleccionados.length === 0} 
                                onPress={borrarPedidosSeleccionados}
                            >
                                <Text style={styles.txtBtnConfirmarBorrar}>Eliminar ({seleccionados.length})</Text>
                            </Pressable>
                        </>
                    )}
                </View>
            </View>

            <View style={styles.barraFiltros}>
                <View style={[styles.filtroWrapper, { zIndex: openEstado ? 3000 : 2000 }]}>
                    <DropDownPicker
                        open={openEstado}
                        value={filtroEstado}
                        items={itemsEstado}
                        setOpen={setOpenEstado}
                        setValue={setFiltroEstado}
                        setItems={setItemsEstado}
                        multiple={true}
                        mode="BADGE"
                        placeholder="Filtrar por Estado"
                        listMode="SCROLLVIEW"
                        onOpen={() => { setOpenCurso(false); setOpenPago(false); setOpenEmpaq(false); }}
                        style={styles.dropdown}
                        textStyle={styles.textoDropdown}
                        badgeStyle={styles.badgeDropdown}
                        badgeTextStyle={styles.textoBadgeDropdown}
                    />
                </View>
                <View style={[styles.filtroWrapper, { zIndex: openCurso ? 3000 : 1000 }]}>
                    <DropDownPicker
                        open={openCurso}
                        value={filtroCurso}
                        items={itemsCurso}
                        setOpen={setOpenCurso}
                        setValue={setFiltroCurso}
                        setItems={setItemsCurso}
                        multiple={true}
                        mode="BADGE"
                        placeholder="Filtrar por Curso"
                        listMode="SCROLLVIEW"
                        onOpen={() => { setOpenEstado(false); setOpenPago(false); setOpenEmpaq(false); }}
                        style={styles.dropdown}
                        textStyle={styles.textoDropdown}
                        badgeStyle={styles.badgeDropdown}
                        badgeTextStyle={styles.textoBadgeDropdown}
                        dropDownContainerStyle={styles.dropdownContainer}
                    />
                </View>
                <View style={[styles.filtroWrapper, { zIndex: openPago ? 3000 : 500 }]}>
                    <DropDownPicker
                        open={openPago}
                        value={filtroPago}
                        items={itemsPago}
                        setOpen={setOpenPago}
                        setValue={setFiltroPago}
                        setItems={setItemsPago}
                        multiple={true}
                        mode="BADGE"
                        placeholder="Filtrar por Pago"
                        listMode="SCROLLVIEW"
                        onOpen={() => { setOpenEstado(false); setOpenCurso(false); setOpenEmpaq(false); }}
                        style={styles.dropdown}
                        textStyle={styles.textoDropdown}
                        badgeStyle={styles.badgeDropdown}
                        badgeTextStyle={styles.textoBadgeDropdown}
                        dropDownContainerStyle={styles.dropdownContainer}
                    />
                </View>
                <View style={[styles.filtroWrapper, { zIndex: openEmpaq ? 3000 : 300 }]}>
                    <DropDownPicker
                        open={openEmpaq}
                        value={filtroEmpaq}
                        items={itemsEmpaq}
                        setOpen={setOpenEmpaq}
                        setValue={setFiltroEmpaq}
                        setItems={setItemsEmpaq}
                        multiple={true}
                        mode="BADGE"
                        placeholder="Filtrar por Empaquetado"
                        listMode="SCROLLVIEW"
                        onOpen={() => { setOpenEstado(false); setOpenCurso(false); setOpenPago(false); }}
                        style={styles.dropdown}
                        textStyle={styles.textoDropdown}
                        badgeStyle={styles.badgeDropdown}
                        badgeTextStyle={styles.textoBadgeDropdown}
                        dropDownContainerStyle={styles.dropdownContainer}
                    />
                </View>
            </View>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                {pedidosFiltrados.length === 0 ? (
                    <View style={styles.estadoVacio}>
                        <Text style={styles.txtEstadoVacio}>No se encontraron pedidos con estos filtros.</Text>
                    </View>
                ) : (
                    <>
                        <View style={styles.gridTarjetas}>
                            {pedidosPaginados.map(pedido => {
                                const badge = getEstilosBadge(pedido.estado);
                                const isSelected = seleccionados.includes(pedido.id);
                                return (
                                    <View key={pedido.id} style={styles.tarjeta}>
                                        <Pressable
                                            style={[styles.tarjetaInfo, modoEliminar && isSelected && styles.tarjetaSeleccionada]}
                                            {...aEnlace(modoEliminar ? null : `/admin/pedidos/${pedido.id}`, () => {
                                                if (modoEliminar) {
                                                    seleccionarEliminar(pedido.id);
                                                } else {
                                                    router.push(`/admin/pedidos/${pedido.id}` as any);
                                                }
                                            })}
                                        >
                                            <View style={styles.filaTop}>
                                                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                                                    {modoEliminar && (
                                                        <View style={[styles.checkOuter, isSelected && styles.checkInner]}>
                                                            {isSelected && <Text style={{color: 'white', fontWeight: 'bold', fontSize: 12}}>✓</Text>}
                                                        </View>
                                                    )}
                                                    <View style={{ flexShrink: 1 }}>
                                                        <Text style={styles.idPedido}>{etiquetaPedido(pedido.usuarios, pedido.id, numerosPedido[pedido.id])}</Text>
                                                        <Text style={{ fontSize: 11, color: '#9ca3af' }}>#{pedido.id.slice(0, 8).toUpperCase()}</Text>
                                                    </View>
                                                </View>
                                                <View style={[styles.badgeEstado, badge.bg]}>
                                                    <Text style={[styles.txtBadgeEstado, badge.txt]}>{pedido.estado}</Text>
                                                </View>
                                            </View>
                                            <View style={styles.datosCliente}>
                                                <Text style={styles.txtDato}><FontAwesome name="calendar" size={16} color="black" /> {fechaCorta(pedido.created_at)}</Text>
                                                <Pressable
                                                    disabled={modoEliminar || !pedido.user_id}
                                                    {...aEnlace(modoEliminar || !pedido.user_id ? null : `/admin/usuarios/${pedido.user_id}`, () => router.push(`/admin/usuarios/${pedido.user_id}` as any))}
                                                >
                                                    <Text style={[styles.txtDato, pedido.user_id && !modoEliminar ? { color: '#2563eb', textDecorationLine: 'underline' } : null]}><FontAwesome5 name="user" size={14} color={pedido.user_id && !modoEliminar ? '#2563eb' : 'black'} /> {pedido.usuarios?.nombre || "Desconocido"}</Text>
                                                </Pressable>
                                                <Text style={styles.txtDato}><FontAwesome5 name="book" size={14} color="black" /> {pedido.usuarios?.curso || "Desconocido"}</Text>
                                            </View>
                                            <Text style={styles.precioTotal}>{euros(pedido.total)}</Text>
                                            <Text style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: pedido.pagado ? '#dcfce7' : '#fee2e2', color: pedido.pagado ? '#166534' : '#991b1b', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, fontWeight: 'bold', fontSize: 12 }}>{pedido.pagado ? 'Pagado' : 'Sin pagar'}</Text>
                                            {pedido.nota ? (
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }} accessibilityLabel="Pedido con nota">
                                                    <Ionicons name="chatbubble-ellipses" size={16} color="#b45309" />
                                                    <Text style={{ fontSize: 12, color: '#b45309', fontWeight: 'bold' }}>Con nota</Text>
                                                </View>
                                            ) : null}
                                        </Pressable>
                                        <View style={styles.tarjetaAcciones}>
                                            <Pressable
                                                accessibilityRole="checkbox"
                                                accessibilityState={{ checked: !!pedido.pagado }}
                                                style={[styles.btnCambiarEstado, pedido.pagado ? { backgroundColor: '#16a34a', borderColor: '#16a34a' } : null]}
                                                onPress={() => cambiarPago(pedido)}
                                            >
                                                <Text style={[styles.txtCambiarEstado, pedido.pagado ? { color: '#fff' } : null]}>{pedido.pagado ? '✓ Pagado' : 'Marcar pagado'}</Text>
                                            </Pressable>
                                            {pedido.estado !== 'Cancelado' && (pedido.detalles_pedido || []).length > 0 ? (
                                                <Pressable
                                                    accessibilityRole="checkbox"
                                                    accessibilityState={{ checked: sinEmpaquetar(pedido) === 0 }}
                                                    style={[styles.btnCambiarEstado, sinEmpaquetar(pedido) === 0 ? { backgroundColor: '#16a34a', borderColor: '#16a34a' } : null]}
                                                    onPress={() => cambiarEmpaquetado(pedido)}
                                                >
                                                    <Text style={[styles.txtCambiarEstado, sinEmpaquetar(pedido) === 0 ? { color: '#fff' } : null]}>{sinEmpaquetar(pedido) === 0 ? '✓ Completado' : `Sin empaquetar: ${sinEmpaquetar(pedido)}`}</Text>
                                                </Pressable>
                                            ) : null}
                                            {['Pendiente', 'Completado', 'Entregado', 'Cancelado'].map(est => (
                                                <Pressable
                                                    key={est}
                                                    style={[
                                                        styles.btnCambiarEstado,
                                                        pedido.estado === est ? styles.btnEstadoActual : null
                                                    ]}
                                                    onPress={() => cambiarEstado(pedido.id, est)}
                                                >
                                                    <Text style={[
                                                        styles.txtCambiarEstado,
                                                        pedido.estado === est ? styles.txtEstadoActual : null
                                                    ]}>
                                                        {est}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                        {totalPaginas > 1 && (
                            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingTop: 30, paddingBottom: 10, gap: 15 }}>
                                <Pressable 
                                    style={[{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 }, paginaActual === 1 ? { backgroundColor: '#cbd5e1' } : { backgroundColor: '#3b82f6' }]}
                                    disabled={paginaActual === 1}
                                    onPress={() => setPaginaActual(p => p - 1)}
                                >
                                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Anterior</Text>
                                </Pressable>
                                <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#475569' }}>
                                    Página {paginaActual} de {totalPaginas}
                                </Text>
                                <Pressable 
                                    style={[{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 }, paginaActual === totalPaginas ? { backgroundColor: '#cbd5e1' } : { backgroundColor: '#3b82f6' }]}
                                    disabled={paginaActual === totalPaginas}
                                    onPress={() => setPaginaActual(p => p + 1)}
                                >
                                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Siguiente</Text>
                                </Pressable>
                            </View>
                        )}
                    </>
                )}
            </ScrollView>
        </View>
    );
}