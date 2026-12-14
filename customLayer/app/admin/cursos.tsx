import { View, Text, ScrollView, Pressable, ActivityIndicator, TextInput } from 'react-native';
import { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';
import { supabase } from '../../lib/supabase';

/**
 * Etapas y cursos del registro de alumnos.
 * Lo que se añade aquí sale en el registro y en los filtros del panel.
 */
export default function Cursos() {
    const API = process.env.EXPO_PUBLIC_API_URL || '';
    const [grupos, setGrupos] = useState<Record<string, string[]>>({});
    const [nuevos, setNuevos] = useState<Record<string, string>>({});
    const [etapaNueva, setEtapaNueva] = useState('');
    const [cursoNuevo, setCursoNuevo] = useState('');
    const [cargando, setCargando] = useState(true);

    const pedir = async (ruta: string, metodo: string, cuerpo?: any) => {
        const { data: { session } } = await supabase.auth.getSession();
        return fetch(`${API}${ruta}`, {
            method: metodo,
            headers: { 'Authorization': `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
            body: cuerpo ? JSON.stringify(cuerpo) : undefined
        });
    };

    useEffect(() => {
        fetch(`${API}/api/cursos`)
            .then((r) => (r.ok ? r.json() : {}))
            .then((d) => setGrupos(d && typeof d === 'object' ? (d as Record<string, string[]>) : {}))
            .catch(() => Toast.show({ type: 'error', text1: 'Error de conexión' }))
            .finally(() => setCargando(false));
    }, []);

    const anadir = async (etapa: string, nombre: string) => {
        if (!etapa.trim() || !nombre.trim()) return false;
        try {
            const res = await pedir('/api/admin/cursos', 'POST', { etapa, nombre });
            if (!res.ok) { Toast.show({ type: 'error', text1: 'No se pudo añadir' }); return false; }
            setGrupos(await res.json());
            Toast.show({ type: 'success', text1: 'Curso añadido' });
            return true;
        } catch (e) {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
            return false;
        }
    };

    const borrar = async (etapa: string, nombre: string) => {
        try {
            const res = await pedir(`/api/admin/cursos?etapa=${encodeURIComponent(etapa)}&nombre=${encodeURIComponent(nombre)}`, 'DELETE');
            if (!res.ok) { Toast.show({ type: 'error', text1: 'No se pudo borrar' }); return; }
            setGrupos(await res.json());
            Toast.show({ type: 'success', text1: 'Curso borrado' });
        } catch (e) {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };

    const caja = { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#e5e7eb' } as const;
    const input = { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 } as const;
    const botonAnadir = { backgroundColor: '#16a34a', paddingHorizontal: 18, justifyContent: 'center', borderRadius: 8 } as const;

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#f8f9fa' }} contentContainerStyle={{ padding: 20, maxWidth: 700, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#111827' }}>Cursos</Text>
            <Text style={{ color: '#64748b', marginTop: 4, marginBottom: 14 }}>
                Salen en el desplegable cuando un alumno se registra. Si borras uno, los alumnos que ya lo tienen lo conservan.
            </Text>

            {cargando ? (
                <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 30 }} />
            ) : (
                <>
                    {Object.entries(grupos).map(([etapa, cursos]) => (
                        <View key={etapa} style={caja}>
                            <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#111827', marginBottom: 10 }}>{etapa}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                                {cursos.map((c) => (
                                    <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f1f5f9', borderRadius: 999, paddingVertical: 6, paddingLeft: 12, paddingRight: 8 }}>
                                        <Text style={{ color: '#111827', fontWeight: '600' }}>{c}</Text>
                                        <Pressable onPress={() => borrar(etapa, c)}>
                                            <Text style={{ color: '#dc2626', fontWeight: 'bold', fontSize: 16 }}>×</Text>
                                        </Pressable>
                                    </View>
                                ))}
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                <TextInput
                                    value={nuevos[etapa] || ''}
                                    onChangeText={(v) => setNuevos((p) => ({ ...p, [etapa]: v }))}
                                    onSubmitEditing={async () => { if (await anadir(etapa, nuevos[etapa] || '')) setNuevos((p) => ({ ...p, [etapa]: '' })); }}
                                    placeholder={`Nuevo curso de ${etapa}`}
                                    maxLength={60}
                                    style={input}
                                />
                                <Pressable onPress={async () => { if (await anadir(etapa, nuevos[etapa] || '')) setNuevos((p) => ({ ...p, [etapa]: '' })); }} style={botonAnadir}>
                                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>Añadir</Text>
                                </Pressable>
                            </View>
                        </View>
                    ))}

                    <View style={caja}>
                        <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#111827', marginBottom: 10 }}>Nueva etapa</Text>
                        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                            <TextInput value={etapaNueva} onChangeText={setEtapaNueva} placeholder='Etapa. Ej: FP Básica' maxLength={40} style={{ ...input, minWidth: 180 }} />
                            <TextInput value={cursoNuevo} onChangeText={setCursoNuevo} placeholder='Primer curso. Ej: 1º FPB' maxLength={60} style={{ ...input, minWidth: 180 }} />
                            <Pressable
                                onPress={async () => { if (await anadir(etapaNueva, cursoNuevo)) { setEtapaNueva(''); setCursoNuevo(''); } }}
                                style={{ ...botonAnadir, paddingVertical: 10 }}
                            >
                                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Crear</Text>
                            </Pressable>
                        </View>
                    </View>
                </>
            )}
        </ScrollView>
    );
}
