import { View, Text, Pressable, ScrollView, Image, Modal, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';
import { supabase } from '../lib/supabase';
import { traducirError } from '../lib/errores';
import { euros, plural } from '../lib/formato';
import { Campana, useCampana } from '../lib/campana';

/**
 * Ventana para traer productos de otra campaña. Se copian con sus modelos, su precio y su coste.
 * Son copias: cambiar una no toca la original.
 */
export default function CopiarProductos({ destino, alCerrar }: { destino: Campana; alCerrar: (copiados: boolean) => void }) {
    const { campanas } = useCampana();
    const origenes = campanas.filter(c => c.id !== destino.id && c.productos > 0);
    const [origen, setOrigen] = useState(origenes[0]?.id);
    const [productos, setProductos] = useState<any[] | null>(null);
    const [marcados, setMarcados] = useState<string[]>([]);
    const [copiando, setCopiando] = useState(false);

    const pedir = async (ruta: string, cuerpo?: any) => {
        const { data: { session } } = await supabase.auth.getSession();
        return fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/${ruta}`, {
            method: cuerpo ? 'POST' : 'GET',
            headers: { Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
            body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        });
    };

    useEffect(() => {
        let vivo = true;
        setProductos(null);
        setMarcados([]);
        pedir(`productos?campana=${origen}`).then(r => (r.ok ? r.json() : [])).then(d => { if (vivo) setProductos(d); }).catch(() => { if (vivo) setProductos([]); });
        return () => { vivo = false; };
    }, [origen]);

    const copiar = async () => {
        if (copiando || marcados.length === 0) return;
        setCopiando(true);
        try {
            const res = await pedir(`campanas/${destino.id}/copiar`, { productos: marcados });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) { Toast.show({ type: 'error', text1: traducirError(d.detail, 'No se pudieron copiar') }); setCopiando(false); return; }
            Toast.show({ type: 'success', text1: d.copiados === 1 ? 'Producto copiado' : `${d.copiados} productos copiados` });
            alCerrar(true);
        } catch {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
            setCopiando(false);
        }
    };

    const todos = !!productos?.length && marcados.length === productos.length;
    const casilla = (si: boolean) => <Ionicons name={si ? 'checkbox' : 'square-outline'} size={24} color={si ? '#2563eb' : '#94a3b8'} />;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={() => alCerrar(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 20, width: '100%', maxWidth: 520, maxHeight: '90%', gap: 12 }}>
                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#0f172a' }}>Copiar productos a {destino.nombre}</Text>
                    {origenes.length > 1 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {origenes.map(c => (
                                <Pressable key={c.id} onPress={() => setOrigen(c.id)} style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.id === origen ? '#2563eb' : '#e2e8f0' }}>
                                    <Text style={{ color: c.id === origen ? '#fff' : '#1e293b', fontWeight: '700' }}>{c.nombre}</Text>
                                </Pressable>
                            ))}
                        </View>
                    ) : <Text style={{ color: '#64748b' }}>De {origenes[0]?.nombre}. Los originales no se tocan.</Text>}

                    {productos === null ? <ActivityIndicator size="large" color="#3b82f6" style={{ marginVertical: 30 }} /> : (
                        <ScrollView style={{ flexShrink: 1 }}>
                            <Pressable onPress={() => setMarcados(todos ? [] : productos.map(p => p.id))} accessibilityRole="checkbox" accessibilityState={{ checked: todos }}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
                                {casilla(todos)}<Text style={{ color: '#1e293b', fontWeight: '700' }}>Todos</Text>
                            </Pressable>
                            {productos.map(p => {
                                const si = marcados.includes(p.id);
                                return (
                                    <Pressable key={p.id} onPress={() => setMarcados(si ? marcados.filter(x => x !== p.id) : [...marcados, p.id])} accessibilityRole="checkbox" accessibilityState={{ checked: si }} accessibilityLabel={p.nombre}
                                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
                                        {casilla(si)}
                                        <Image source={{ uri: p.modelos?.[0]?.imagen }} style={{ width: 40, height: 40, borderRadius: 6, backgroundColor: '#f1f5f9' }} />
                                        <Text style={{ color: '#0f172a', fontWeight: '600', flex: 1 }}>{p.nombre}</Text>
                                        <Text style={{ color: '#475569' }}>{euros(p.precio)}</Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    )}

                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                        <Pressable onPress={() => alCerrar(false)} style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#e2e8f0' }}>
                            <Text style={{ color: '#1e293b', fontWeight: '700' }}>Cancelar</Text>
                        </Pressable>
                        <Pressable onPress={copiar} disabled={marcados.length === 0 || copiando} style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#16a34a', opacity: marcados.length === 0 || copiando ? 0.5 : 1 }}>
                            <Text style={{ color: '#fff', fontWeight: '700' }}>{copiando ? 'Copiando...' : marcados.length ? `Copiar ${plural(marcados.length, 'producto', 'productos')}` : 'Copiar'}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}
