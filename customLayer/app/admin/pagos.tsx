import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { traducirError } from '../../lib/errores';
import { useEsMovilWeb } from '../../lib/responsive';
import { euros } from '../../lib/formato';
import Toast from 'react-native-toast-message';
import Desplegable from '../../componentes/desplegable';
import { useFiltroGuardado } from '../../lib/filtroGuardado';
import { porCampana, useCampana } from '../../lib/campana';

const API_URL = `${process.env.EXPO_PUBLIC_API_URL || ''}/api`;

type Bola = { id: string; modelo: string; nombre: string; cantidad: number; pagada: boolean };
type Persona = { user_id?: string; nombre: string; curso: string; bolas: number; nombres: Bola[]; total: number; pagado: number; pendiente: number; estado: 'Pagado' | 'Parcial' | 'No pagado' };
type Filtro = 'todos' | 'no_pagados' | 'parcial' | 'pagados';

const colorEstado = (e: string) => e === 'Pagado' ? { fondo: '#dcfce7', texto: '#166534' } : e === 'Parcial' ? { fondo: '#fef3c7', texto: '#92400e' } : { fondo: '#fee2e2', texto: '#991b1b' };

/**
 * Quien ha pedido, cuantas bolas, con que nombres y cuanto dinero.
 * Se puede ver solo los que no han pagado (o los que si) y filtrar por curso.
 */
export default porCampana(PagosAdmin);

function PagosAdmin() {
    const movil = useEsMovilWeb();
    const { conCampana } = useCampana();
    const [cargando, setCargando] = useState(true);
    const [gente, setGente] = useState<Persona[]>([]);
    const [filtro, setFiltro] = useFiltroGuardado<Filtro>('pagos.filtro', 'no_pagados');
    const [curso, setCurso] = useFiltroGuardado('pagos.curso', 'Todos');
    const [abierto, setAbierto] = useState(false);
    const [busqueda, setBusqueda] = useFiltroGuardado('pagos.busqueda', '');

    const cargar = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        try {
            const res = await fetch(conCampana(`${API_URL}/admin/pagos`), { headers: { Authorization: `Bearer ${session.access_token}` } });
            if (res.ok) setGente(await res.json());
            else {
                const d = await res.json().catch(() => ({}));
                Toast.show({ type: 'error', text1: traducirError(d.detail, 'No se pudo cargar la lista') });
            }
        } catch {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        } finally {
            setCargando(false);
        }
    };
    useEffect(() => { cargar(); }, []);

    // Marca o desmarca como pagado: a toda la persona o a una sola bola. Se guarda igual que en el resto del panel.
    const cambiar = async (ruta: string, cuerpo: any) => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch(`${API_URL}${ruta}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
                body: JSON.stringify(cuerpo),
            });
            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                Toast.show({ type: 'error', text1: traducirError(d.detail, 'No se pudo guardar el pago') });
                return;
            }
            await cargar();
        } catch {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };
    const pagarPersona = (p: Persona) => p.user_id && cambiar(conCampana(`/admin/resumen/${p.user_id}/pagado`), { pagado: p.estado !== 'Pagado' });
    const pagarBola = (b: Bola) => b.id && cambiar(`/admin/lineas/${b.id}/pagadas`, { valor: b.pagada ? 0 : b.cantidad });

    const cursos = useMemo(() => ['Todos', ...Array.from(new Set(gente.map(p => p.curso).filter(Boolean))).sort()], [gente]);

    const visibles = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        return gente.filter(p =>
            (filtro === 'todos' || (filtro === 'pagados' ? p.estado === 'Pagado' : filtro === 'parcial' ? p.estado === 'Parcial' : p.estado !== 'Pagado'))
            && (curso === 'Todos' || p.curso === curso)
            && (!q || p.nombre.toLowerCase().includes(q)));
    }, [gente, filtro, curso, busqueda]);

    const totales = useMemo(() => ({
        personas: visibles.length,
        bolas: visibles.reduce((t, p) => t + p.bolas, 0),
        total: visibles.reduce((t, p) => t + p.total, 0),
        cobrado: visibles.reduce((t, p) => t + p.pagado, 0),
        pendiente: visibles.reduce((t, p) => t + p.pendiente, 0),
    }), [visibles]);

    const chip = (valor: Filtro, texto: string) => (
        <Pressable key={valor} onPress={() => setFiltro(valor)} accessibilityRole="button" accessibilityState={{ selected: filtro === valor }}
            style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: filtro === valor ? '#2563eb' : '#e2e8f0' }}>
            <Text style={{ color: filtro === valor ? '#fff' : '#1e293b', fontWeight: '700' }}>{texto}</Text>
        </Pressable>
    );

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#f8fafc' }} contentContainerStyle={{ padding: movil ? 14 : 28, paddingBottom: 60 }}>
            <Text style={{ fontSize: movil ? 22 : 28, fontWeight: 'bold', color: '#1e293b', marginBottom: 14 }}>Pagos</Text>

            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                {chip('no_pagados', 'No pagados')}
                {chip('parcial', 'Parcial')}
                {chip('pagados', 'Pagados')}
                {chip('todos', 'Todos')}
            </View>

            <View style={{ flexDirection: movil ? 'column' : 'row', gap: 10, marginBottom: 14, alignItems: movil ? 'stretch' : 'flex-start', zIndex: 20 }}>
                <TextInput value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre"
                    style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, flex: movil ? undefined : 1 }} />
                <Desplegable titulo="Curso" opciones={cursos} valor={curso} abierto={abierto} ancho={movil ? 180 : 200}
                    alAbrir={() => setAbierto(!abierto)} alElegir={(v) => { setCurso(v); setAbierto(false); }} />
            </View>

            <View style={{ backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 14, marginBottom: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
                <Text style={{ color: '#334155' }}><Text style={{ fontWeight: 'bold' }}>{totales.personas}</Text> {totales.personas === 1 ? 'persona' : 'personas'}</Text>
                <Text style={{ color: '#334155' }}><Text style={{ fontWeight: 'bold' }}>{totales.bolas}</Text> bolas</Text>
                <Text style={{ color: '#334155' }}>Total <Text style={{ fontWeight: 'bold' }}>{euros(totales.total)}</Text></Text>
                <Text style={{ color: '#166534' }}>Cobrado <Text style={{ fontWeight: 'bold' }}>{euros(totales.cobrado)}</Text></Text>
                <Text style={{ color: '#991b1b' }}>Por cobrar <Text style={{ fontWeight: 'bold' }}>{euros(totales.pendiente)}</Text></Text>
            </View>

            {cargando ? <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 40 }} /> : visibles.length === 0 ? (
                <Text style={{ color: '#64748b', marginTop: 20 }}>No hay nadie con este filtro.</Text>
            ) : (
                <View style={{ gap: 10 }}>
                    {visibles.map((p, i) => {
                        const c = colorEstado(p.estado);
                        return (
                            <View key={`${p.nombre}-${i}`} style={{ backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 14 }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                    <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#111827', flexShrink: 1 }}>{p.nombre}{p.curso ? ` (${p.curso})` : ''}</Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                        <Text style={{ backgroundColor: c.fondo, color: c.texto, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, fontWeight: 'bold', fontSize: 12 }}>{p.estado}</Text>
                                        {p.user_id ? (
                                            <Pressable onPress={() => pagarPersona(p)} accessibilityRole="checkbox" accessibilityState={{ checked: p.estado === 'Pagado' }}
                                                style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: p.estado === 'Pagado' ? '#16a34a' : '#fff', borderWidth: 1, borderColor: '#16a34a' }}>
                                                <Text style={{ fontWeight: 'bold', fontSize: 13, color: p.estado === 'Pagado' ? '#fff' : '#15803d' }}>{p.estado === 'Pagado' ? '✓ Pagado' : 'Marcar pagado'}</Text>
                                            </Pressable>
                                        ) : null}
                                    </View>
                                </View>
                                <Text style={{ color: '#475569', marginTop: 4 }}>
                                    {p.bolas} {p.bolas === 1 ? 'bola' : 'bolas'} · Total <Text style={{ fontWeight: 'bold' }}>{euros(p.total)}</Text>
                                    {p.pagado > 0 && p.pendiente > 0 ? <Text style={{ color: '#166534' }}> · Pagado <Text style={{ fontWeight: 'bold' }}>{euros(p.pagado)}</Text></Text> : null}
                                    {p.pendiente > 0 ? <Text style={{ color: '#991b1b' }}> · Pendiente <Text style={{ fontWeight: 'bold' }}>{euros(p.pendiente)}</Text></Text> : null}
                                </Text>
                                <View style={{ marginTop: 6, gap: 2 }}>
                                    {p.nombres.map((b, j) => (
                                        <Pressable key={j} onPress={() => pagarBola(b)} accessibilityRole="checkbox" accessibilityState={{ checked: b.pagada }}
                                            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 }}>
                                            <Ionicons name={b.pagada ? 'checkbox' : 'square-outline'} size={20} color={b.pagada ? '#15803d' : '#94a3b8'} />
                                            <Text style={{ color: b.pagada ? '#166534' : '#334155', fontSize: 13 }}>
                                                {b.modelo}: {b.nombre ? `"${b.nombre}"` : 'sin texto'}{b.cantidad > 1 ? ` ×${b.cantidad}` : ''}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}
        </ScrollView>
    );
}
