import { View, Text, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Campana, situacion, useCampana } from '../lib/campana';
import { aEnlace } from '../lib/enlace';
import { useEsMovilWeb } from '../lib/responsive';

export const ASPECTO = {
    tienda: { texto: 'En la tienda', fondo: '#dcfce7', color: '#166534', barra: '#ffffff', borde: '#e2e8f0' },
    preparando: { texto: 'En preparación', fondo: '#dbeafe', color: '#1d4ed8', barra: '#eff6ff', borde: '#bfdbfe' },
    antigua: { texto: 'Antigua', fondo: '#fef3c7', color: '#92400e', barra: '#fffbeb', borde: '#fde68a' },
};

export function InsigniaCampana({ c }: { c: Campana }) {
    const a = ASPECTO[situacion(c)];
    return <Text style={{ backgroundColor: a.fondo, color: a.color, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, fontWeight: 'bold', fontSize: 12 }}>{a.texto}</Text>;
}

/**
 * Barra de arriba del panel: dice qué campaña se está mirando y deja cambiar a otra.
 * Cambia de color si no es la de la tienda, para no confundir los pedidos de una con los de otra.
 */
export default function BarraCampana() {
    const { campanas, vista, ver } = useCampana();
    const router = useRouter();
    const movil = useEsMovilWeb();
    const [abierta, setAbierta] = useState(false);
    if (!vista) return null;
    const a = ASPECTO[situacion(vista)];
    const activa = campanas.find(c => c.activa);

    return (
        <View style={{ backgroundColor: a.barra, borderBottomWidth: 1, borderBottomColor: a.borde, paddingHorizontal: movil ? 14 : 28, paddingVertical: 10, zIndex: 50 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <Text style={{ color: '#475569', fontWeight: '600' }}>Campaña</Text>
                <View>
                    <Pressable onPress={() => setAbierta(!abierta)} accessibilityLabel="Cambiar de campaña" accessibilityState={{ expanded: abierta }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
                        <Text style={{ color: '#0f172a', fontWeight: '700', fontSize: 15 }}>{vista.nombre}</Text>
                        <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={16} color="#64748b" />
                    </Pressable>
                    {abierta ? (
                        <View style={{ position: 'absolute', top: 44, left: 0, width: movil ? 280 : 320, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden', zIndex: 60,
                            shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}>
                            <ScrollView style={{ maxHeight: 300 }}>
                                {campanas.map(c => (
                                    <Pressable key={c.id} onPress={() => { setAbierta(false); if (c.id !== vista.id) ver(c.activa ? null : c.id); }}
                                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', backgroundColor: c.id === vista.id ? '#eff6ff' : '#fff' }}>
                                        <Text style={{ color: '#0f172a', fontWeight: c.id === vista.id ? '700' : '500', flexShrink: 1 }}>{c.nombre}</Text>
                                        <InsigniaCampana c={c} />
                                    </Pressable>
                                ))}
                            </ScrollView>
                            <Pressable {...aEnlace('/admin/campanas', () => { setAbierta(false); router.push('/admin/campanas' as any); })}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 11 }}>
                                <Ionicons name="add" size={18} color="#1d4ed8" />
                                <Text style={{ color: '#1d4ed8', fontWeight: '700' }}>Nueva campaña</Text>
                            </Pressable>
                        </View>
                    ) : null}
                </View>
                <InsigniaCampana c={vista} />
                {!vista.activa && activa ? (
                    <Pressable onPress={() => ver(null)} style={{ paddingVertical: 6 }}>
                        <Text style={{ color: a.color, fontWeight: '700', textDecorationLine: 'underline' }}>Volver a {activa.nombre}</Text>
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}
