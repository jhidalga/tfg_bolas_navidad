import { View, Text, ScrollView, Pressable, ActivityIndicator, TextInput } from 'react-native';
import { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';
import { supabase } from '../../lib/supabase';

/**
 * Departamentos del registro de profesores.
 * Lo que se añade aquí sale en el desplegable del registro y en los filtros del panel.
 */
export default function Departamentos() {
    const API = process.env.EXPO_PUBLIC_API_URL || '';
    const [lista, setLista] = useState<string[]>([]);
    const [nuevo, setNuevo] = useState('');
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
        fetch(`${API}/api/departamentos`)
            .then((r) => (r.ok ? r.json() : []))
            .then((d) => setLista(Array.isArray(d) ? d : []))
            .catch(() => Toast.show({ type: 'error', text1: 'Error de conexión' }))
            .finally(() => setCargando(false));
    }, []);

    const anadir = async () => {
        const nombre = nuevo.trim();
        if (!nombre) return;
        try {
            const res = await pedir('/api/admin/departamentos', 'POST', { nombre });
            if (!res.ok) { Toast.show({ type: 'error', text1: 'No se pudo añadir' }); return; }
            setLista(await res.json());
            setNuevo('');
            Toast.show({ type: 'success', text1: 'Departamento añadido' });
        } catch (e) {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };

    const borrar = async (nombre: string) => {
        try {
            const res = await pedir(`/api/admin/departamentos/${encodeURIComponent(nombre)}`, 'DELETE');
            if (!res.ok) { Toast.show({ type: 'error', text1: 'No se pudo borrar' }); return; }
            setLista(await res.json());
            Toast.show({ type: 'success', text1: 'Departamento borrado' });
        } catch (e) {
            Toast.show({ type: 'error', text1: 'Error de conexión' });
        }
    };

    return (
        <ScrollView style={{ flex: 1, backgroundColor: '#f8f9fa' }} contentContainerStyle={{ padding: 20, maxWidth: 700, width: '100%', alignSelf: 'center' }}>
            <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#111827' }}>Departamentos</Text>
            <Text style={{ color: '#64748b', marginTop: 4, marginBottom: 14 }}>
                Salen en el desplegable cuando un profesor se registra. Si borras uno, los profesores que ya lo tienen lo conservan.
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 18 }}>
                <TextInput
                    value={nuevo}
                    onChangeText={setNuevo}
                    onSubmitEditing={anadir}
                    placeholder='Nuevo departamento'
                    maxLength={60}
                    style={{ flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 }}
                />
                <Pressable onPress={anadir} style={{ backgroundColor: '#16a34a', paddingHorizontal: 18, justifyContent: 'center', borderRadius: 8 }}>
                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>Añadir</Text>
                </Pressable>
            </View>

            {cargando ? (
                <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 30 }} />
            ) : (
                lista.map((d) => (
                    <View key={d} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#e5e7eb' }}>
                        <Text style={{ color: '#111827', fontWeight: '600' }}>{d}</Text>
                        <Pressable onPress={() => borrar(d)} style={{ backgroundColor: '#fee2e2', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 }}>
                            <Text style={{ color: '#dc2626', fontWeight: 'bold' }}>Borrar</Text>
                        </Pressable>
                    </View>
                ))
            )}
        </ScrollView>
    );
}
