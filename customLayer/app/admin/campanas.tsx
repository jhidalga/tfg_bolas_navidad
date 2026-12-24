import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { supabase } from '../../lib/supabase';
import { traducirError } from '../../lib/errores';
import { useEsMovilWeb } from '../../lib/responsive';
import { euros, fechaCorta, plural } from '../../lib/formato';
import { useConfirmar } from '../../componentes/confirmar';
import { InsigniaCampana } from '../../componentes/barraCampana';
import { Campana, situacion, useCampana } from '../../lib/campana';
import { NombreTema, ORDEN_TEMAS, TEMAS, aplicarTemaLocal } from '../../lib/tema';

type Ficha = { id: number | null; nombre: string; tema: NombreTema };

/**
 * Campañas de la tienda: Navidad 2026, San Valentín 2027...
 * Aquí se crean, se preparan sin que los alumnos vean nada y se abren. Las antiguas se guardan enteras.
 */
export default function Campanas() {
    const movil = useEsMovilWeb();
    const router = useRouter();
    const { confirmar, avisar, dialogo } = useConfirmar();
    const { campanas, ver, recargar } = useCampana();
    const [ficha, setFicha] = useState<Ficha | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const activa = campanas.find(c => c.activa);

    /** Llama a la API. Devuelve la respuesta, o null si algo ha fallado (el aviso ya ha salido). */
    const pedir = async (ruta: string, metodo: string, fallo: string, cuerpo?: any) => {
        setOcupado(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/campanas${ruta}`, {
                method: metodo,
                headers: { Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
                body: cuerpo ? JSON.stringify(cuerpo) : undefined,
            });
            const d = await res.json().catch(() => ({}));
            if (res.ok) return d;
            Toast.show({ type: 'error', text1: traducirError(d.detail, fallo) });
        } catch {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        } finally {
            setOcupado(false);
        }
        return null;
    };

    const guardar = async () => {
        if (!ficha || ocupado) return;
        if (ficha.nombre.trim().length < 3) { Toast.show({ type: 'error', text1: 'Escribe el nombre de la campaña' }); return; }
        const cuerpo = { nombre: ficha.nombre, tema: ficha.tema };
        const d = ficha.id ? await pedir(`/${ficha.id}`, 'PATCH', 'No se pudo guardar', cuerpo) : await pedir('', 'POST', 'No se pudo crear la campaña', cuerpo);
        if (!d) return;
        Toast.show({ type: 'success', text1: ficha.id ? 'Campaña guardada' : `${d.nombre} creada`, text2: ficha.id ? undefined : 'La tienda sigue igual hasta que la abras.' });
        setFicha(null);
        await recargar();
    };

    const abrir = async (c: Campana) => {
        const avisos = [
            `¿Abrir ${c.nombre}? La tienda cambia para todos: salen sus productos y su tema.`,
            activa ? `${activa.nombre} pasa a antiguas con todo guardado.` : '',
            'Los carritos se vacían.',
            c.sin_coste ? `Ojo, hay ${plural(c.sin_coste, 'producto sin coste. En la hoja de gastos saldrá', 'productos sin coste. En la hoja de gastos saldrán')} con coste 0.` : '',
        ];
        if (!(await confirmar(avisos.filter(Boolean).join(' '), 'Abrir', false))) return;
        const d = await pedir(`/${c.id}/abrir`, 'POST', 'No se pudo abrir la campaña');
        if (!d) return;
        ver(null);
        await recargar();
        Toast.show({ type: 'success', text1: `${c.nombre} ya está en la tienda` });
        if (d.excel === 'falta_script')
            await avisar('El Excel tiene el script antiguo. Los pedidos nuevos no salen en él hasta que pegues el nuevo. Después dale a Enviar al Excel en Pedidos. En la web sí salen todos.');
        setTimeout(() => aplicarTemaLocal(c.tema), 700);
    };

    const borrar = async (c: Campana) => {
        const con = c.productos ? ` con ${plural(c.productos, 'producto', 'productos')}` : '';
        if (!(await confirmar(`¿Borrar ${c.nombre}${con}? No se puede deshacer.`, 'Borrar'))) return;
        if (!(await pedir(`/${c.id}`, 'DELETE', 'No se pudo borrar la campaña'))) return;
        Toast.show({ type: 'success', text1: 'Campaña borrada' });
        await recargar();
    };

    const ir = (c: Campana, ruta: string) => { ver(c.activa ? null : c.id); router.push(ruta as any); };

    const boton = (texto: string, alPulsar: () => void, tipo: 'normal' | 'verde' | 'rojo' = 'normal') => (
        <Pressable key={texto} onPress={alPulsar} disabled={ocupado}
            style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 8, opacity: ocupado ? 0.6 : 1, backgroundColor: tipo === 'verde' ? '#16a34a' : tipo === 'rojo' ? '#fee2e2' : '#e2e8f0' }}>
            <Text style={{ fontWeight: '700', color: tipo === 'verde' ? '#fff' : tipo === 'rojo' ? '#b91c1c' : '#1e293b' }}>{texto}</Text>
        </Pressable>
    );

    const formulario = (f: Ficha) => (
        <View style={{ backgroundColor: '#fff', borderRadius: 14, borderWidth: 2, borderColor: '#3b82f6', padding: 16, marginBottom: 16, gap: 12 }}>
            <Text style={{ fontWeight: '700', color: '#1e293b', fontSize: 16 }}>{f.id ? 'Cambiar campaña' : 'Nueva campaña'}</Text>
            <TextInput value={f.nombre} onChangeText={(nombre) => setFicha({ ...f, nombre })} onSubmitEditing={guardar} placeholder="San Valentín 2027" placeholderTextColor="#94a3b8" maxLength={40} autoFocus
                accessibilityLabel="Nombre de la campaña" style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: '#0f172a' }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <Text style={{ color: '#475569', fontWeight: '600' }}>Tema</Text>
                {ORDEN_TEMAS.map(t => (
                    <Pressable key={t} onPress={() => setFicha({ ...f, tema: t })} accessibilityRole="button" accessibilityState={{ selected: f.tema === t }}
                        style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: f.tema === t ? '#2563eb' : '#e2e8f0' }}>
                        <Text style={{ color: f.tema === t ? '#fff' : '#1e293b', fontWeight: '700' }}>{TEMAS[t].etiqueta}</Text>
                    </Pressable>
                ))}
            </View>
            {f.id ? null : <Text style={{ color: '#64748b', fontSize: 13 }}>Se crea vacía. Los alumnos no ven nada y la tienda sigue igual hasta que la abras.</Text>}
            <View style={{ flexDirection: 'row', gap: 8 }}>
                {boton(ocupado ? 'Guardando...' : f.id ? 'Guardar' : 'Crear', guardar, 'verde')}
                {boton('Cancelar', () => setFicha(null))}
            </View>
        </View>
    );

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#f8fafc' }} contentContainerStyle={{ padding: movil ? 14 : 28, paddingBottom: 60, maxWidth: 980 }}>
            {dialogo}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ fontSize: movil ? 22 : 28, fontWeight: 'bold', color: '#1e293b' }}>Campañas</Text>
                {ficha ? null : boton('+ Nueva campaña', () => setFicha({ id: null, nombre: '', tema: 'normal' }), 'verde')}
            </View>
            <Text style={{ color: '#64748b', marginTop: 4, marginBottom: 18, maxWidth: 640 }}>
                Cada campaña tiene sus pedidos, su hoja de gastos y sus productos, y empieza de cero. En la tienda solo hay una. Las demás se guardan enteras.
            </Text>

            {ficha ? formulario(ficha) : null}
            {campanas.length === 0 ? <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 30 }} /> : campanas.map(c => {
                const s = situacion(c);
                return (
                    <View key={c.id} style={{ backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e2e8f0', padding: 16, marginBottom: 12, gap: 8 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#0f172a' }}>{c.nombre}</Text>
                            <InsigniaCampana c={c} />
                        </View>
                        <Text style={{ color: '#64748b' }}>
                            Tema {TEMAS[c.tema].etiqueta}{c.abierta_en ? ` · Empezó el ${fechaCorta(c.abierta_en)}` : ''} · {plural(c.productos, 'producto', 'productos')}
                        </Text>
                        {s === 'preparando' ? (
                            <Text style={{ color: c.productos_visibles && !c.sin_coste ? '#166534' : '#b45309', fontWeight: '600' }}>
                                {!c.productos_visibles ? 'Falta ponerle productos.' : c.sin_coste ? `${plural(c.sin_coste, 'producto', 'productos')} sin coste. Ponlo para que la hoja de gastos salga bien.` : 'Lista para abrir cuando quieras.'}
                            </Text>
                        ) : (
                            <Text style={{ color: '#334155' }}>
                                {plural(c.pedidos, 'pedido', 'pedidos')} · {plural(c.figuras, 'figura', 'figuras')} · Cobrado {euros(c.cobrado)} · Por cobrar {euros(c.por_cobrar)}
                            </Text>
                        )}
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                            {s === 'preparando' ? null : boton('Pedidos', () => ir(c, '/admin'))}
                            {s === 'preparando' ? null : boton('Hoja de gastos', () => ir(c, '/admin/hoja'))}
                            {boton(c.productos ? 'Productos' : 'Poner productos', () => ir(c, '/admin/productos'), c.productos ? 'normal' : 'verde')}
                            {boton('Cambiar nombre o tema', () => setFicha({ id: c.id, nombre: c.nombre, tema: c.tema }))}
                            {c.activa || !c.productos_visibles ? null : boton(s === 'antigua' ? 'Volver a ponerla en la tienda' : 'Abrir en la tienda', () => abrir(c), s === 'preparando' ? 'verde' : 'normal')}
                            {s === 'preparando' ? boton('Borrar', () => borrar(c), 'rojo') : null}
                        </View>
                    </View>
                );
            })}
        </ScrollView>
    );
}
