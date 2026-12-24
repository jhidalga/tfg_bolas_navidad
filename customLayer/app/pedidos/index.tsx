import { etiquetaPedido } from '../../lib/etiquetaPedido';
import React, { Fragment, useEffect, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Navbar from '../../componentes/navbar'; 
import { supabase } from '../../lib/supabase';
import { styles as estilosEscritorio } from '../../styles/pedidos/pedidos.styles';
import { styles as estilosMovil } from '../../styles/pedidos/pedidos.styles.movil';
import { useEstilos } from '../../lib/responsive';
import { euros, fechaCorta, plural } from '../../lib/formato';
import { Ionicons } from '@expo/vector-icons';
import { tc } from '../../lib/tema';
import { aEnlace } from '../../lib/enlace';

/** Junta los pedidos de cada campaña, en el orden en que vienen: los nuevos primero. */
const porCampana = (pedidos: any[]): [string, any[]][] => {
    const grupos = new Map<string, any[]>();
    pedidos.forEach(p => { const c = p.campanas?.nombre || ''; grupos.set(c, [...(grupos.get(c) || []), p]); });
    return Array.from(grupos.entries());
};

/**
 * Pantalla que lista el historial de pedidos realizados por el usuario activo.
 * Se conecta a la API para recuperar la lista de pedidos y los muestra en 
 * formato de tarjetas, indicando su estado actual, fecha, cantidad de productos y precio total.
 * Permite la navegación hacia los detalles específicos de cada pedido.
 * * @returns Componente principal que renderiza la vista de "Mis Pedidos".
 */
export default function MisPedidos() {
    const styles = useEstilos(estilosEscritorio, estilosMovil);
    const router = useRouter();
    const [pedidos, setPedidos] = useState<any[]>([]);
    const [cargando, setCargando] = useState(true);

    useEffect(() => {
        cargarMisPedidos();
    }, []);

    /**
     * Recupera el historial de pedidos del usuario actual desde la API.
     * Verifica que exista una sesión activa en Supabase; de lo contrario, 
     * redirige al usuario a la pantalla de login.
     */
    const cargarMisPedidos = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            
            if (!session) {
                router.replace('/login');
                return;
            }

            const respuesta = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/pedidos/usuario`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${session.access_token}`
                }
            });

            if (respuesta.ok) {
                const datos = await respuesta.json();
                setPedidos(datos);
            }
        } catch (error) {
            console.error("Error al cargar pedidos:", error);
        } finally {
            setCargando(false);
        }
    };

    /**
     * Devuelve los estilos visuales (color de fondo y texto) correspondientes 
     * al estado actual del pedido para renderizar las insignias (badges).
     * * @param estado - Estado del pedido en texto (ej. 'Cancelado', 'Entregado').
     * @returns Objeto con las clases de estilo para el fondo (`bg`) y el texto (`txt`).
     */
    const getEstilosBadge = (estado: string) => {
        switch (estado) {
            case 'Cancelado': return { bg: styles.bgRojo, txt: styles.txtRojo };
            case 'Completado': return { bg: styles.bgAzul, txt: styles.txtAzul };
            case 'Entregado': return { bg: styles.bgVerde, txt: styles.txtVerde };
            default: return { bg: styles.bgAmbar, txt: styles.txtAmbar }; // Pendiente
        }
    };

    return (
        <View style={styles.contenedorPantalla}>
            <Navbar />
            
            <View style={styles.cabeceraPrincipal}>
                <Text style={styles.tituloHeader}>Tus Pedidos</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                {cargando ? (
                    <View style={styles.estadoVacio}>
                        <ActivityIndicator size="large" color={tc("#3b82f6")} />
                        <Text style={styles.txtEstadoVacio}>Cargando tus pedidos...</Text>
                    </View>
                ) : pedidos.length === 0 ? (
                    <View style={styles.estadoVacio}>
                        <Text style={styles.txtEstadoVacio}>Aún no has realizado ningún pedido.</Text>
                    </View>
                ) : (
                    porCampana(pedidos).map(([campana, suyos], _i, grupos) => (
                    <Fragment key={campana}>
                    {/* Con pedidos de una sola campaña no hace falta decir de cuál son */}
                    {grupos.length > 1 ? <Text style={{ color: tc('#f1cf8a'), fontSize: 18, fontWeight: 'bold', marginTop: 8, marginBottom: 12, marginHorizontal: 4 }}>{campana}</Text> : null}
                    <View style={styles.gridTarjetas}>
                        {suyos.map((pedido) => {
                            const badge = getEstilosBadge(pedido.estado);
                            const cantidadProductos = pedido.detalles_pedido ? pedido.detalles_pedido.length : 0;
                            
                            return (
                                <View key={pedido.id} style={styles.tarjeta}>
                                    <Pressable 
                                        style={styles.tarjetaInfo}
                                        {...aEnlace(`/pedidos/${pedido.id}`, () => router.push(`/pedidos/${pedido.id}` as any))}
                                    >
                                        <View style={styles.filaTop}>
                                            <Text style={styles.idPedido}>{etiquetaPedido(pedido.usuarios, pedido.id, pedido.numero)}</Text>
                                            <View style={[styles.badgeEstado, badge.bg]}>
                                                <Text style={[styles.txtBadgeEstado, badge.txt]}>
                                                    {pedido.estado}
                                                </Text>
                                            </View>
                                        </View>
                                        
                                        <View style={styles.datosCliente}>
                                            <Text style={styles.txtDato}>
                                                Fecha: {fechaCorta(pedido.created_at)}
                                            </Text>
                                            <Text style={styles.txtDato}>
                                                {plural(cantidadProductos, 'producto', 'productos')}
                                            </Text>
                                        </View>
                                        
                                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Text style={styles.precioTotal}>{euros(pedido.total)}</Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                                                <Text style={{ color: '#6b7280', fontSize: 13 }}>Ver detalle</Text>
                                                <Ionicons name="chevron-forward" size={16} color="#6b7280" />
                                            </View>
                                        </View>
                                    </Pressable>
                                </View>
                            );
                        })}
                    </View>
                    </Fragment>
                    ))
                )}
            </ScrollView>
        </View>
    );
}