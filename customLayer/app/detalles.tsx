import React, { useState, useEffect } from 'react';
import PrecioOferta from '../componentes/precioOferta';
import { View, Text, Image, Pressable, TouchableOpacity, ScrollView, Dimensions, TextInput, ActivityIndicator } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { styles as estilosEscritorio } from '../styles/detalles/detalles.styles';
import { styles as estilosMovil } from '../styles/detalles/detalles.styles.movil';
import { useEstilos, useEsMovilWeb } from '../lib/responsive';
import Navbar from '@/componentes/navbar';
import { supabase } from '../lib/supabase';
import { avisarCarrito } from '../lib/contadorCarrito';
import { tc } from '../lib/tema';
import { useConfirmar } from '../componentes/confirmar';

/**
 * Pantalla de detalles de un producto específico.
 * Recupera el identificador del producto mediante parámetros de ruta (Expo Router)
 * y obtiene su información detallada desde la API. 
 * Permite al usuario interactuar seleccionando el modelo, el color, la cantidad 
 * y añadiendo un texto de personalización antes de agregarlo al carrito.
 * * @returns Componente principal que renderiza la vista de detalles del producto.
 */
// Si el modelo se llama "Base" o "Único", la figura se saca del nombre del producto
const claveFigura = (modelo?: string, producto?: string) =>
    !modelo || /^(base|unico|único)$/i.test(modelo.trim()) ? (producto || modelo) : modelo;

export default function DetallesProducto() {
    const styles = useEstilos(estilosEscritorio, estilosMovil);
    const { id } = useLocalSearchParams();
    const [producto, setProducto] = useState<any>(null);
    const [cargando, setCargando] = useState(true);
    const [agregando, setAgregando] = useState(false);
    const { confirmar, dialogo } = useConfirmar();
    const [cantidad, setCantidad] = useState(1);
    
    const insets = useSafeAreaInsets();
    const { width, height } = Dimensions.get('window');
    const esMovilWeb = useEsMovilWeb();
    // En el móvil web siempre en vertical y con la vista previa fija arriba
    const esHorizontal = !esMovilWeb && width > height;
    const router = useRouter();
    const volver = () => { if (router.canGoBack()) router.back(); else router.replace('/inicio'); };
    const botonVolver = (
        <View style={{ width: '100%', maxWidth: esHorizontal ? 1200 : 760, alignSelf: 'center', paddingHorizontal: esHorizontal ? 20 : 14, paddingTop: 12, paddingBottom: esHorizontal ? 0 : 10 }}>
            <Pressable onPress={volver} accessibilityRole="button" accessibilityLabel="Volver" style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, backgroundColor: tc('rgba(230,194,122,0.2)'), borderWidth: 1, borderColor: tc('rgba(230,194,122,0.5)') }}>
                <Ionicons name="arrow-back" size={18} color={tc("#f1cf8a")} />
                <Text style={{ color: tc('#f1cf8a'), fontWeight: '700', fontSize: 14 }}>Volver</Text>
            </Pressable>
        </View>
    );
    
    // Cada bola puede ser de un modelo distinto: un modelo por bola
    const [modeloBase, setModeloBase] = useState('');
    const [modelosSel, setModelosSel] = useState<string[]>(['']);
    const [color, setColor] = useState('');
    // Un nombre por cada bola: con cantidad 4 hay 4 campos
    const [personalizaciones, setPersonalizaciones] = useState<string[]>(['']);
    const [activo, setActivo] = useState(0);
    const textoActivo = personalizaciones[activo] ?? '';
    const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
    const [cargandoPrevia, setCargandoPrevia] = useState(false);

    useEffect(() => {
        const cargarDetalles = async () => {
            try {
                const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/productos/${id}`);
                if (res.ok) {
                    const data = await res.json();
                    setProducto(data);
                    const primero = data.modelos?.[0]?.id || '';
                    setModeloBase(primero);
                    setModelosSel((prev) => prev.map((m) => m || primero));
                    setColor(data.colores?.[0] || '');
                }
            } catch (error) {
                console.error(error);
            } finally {
                setCargando(false);
            }
        };
        if (id) {
            cargarDetalles();
        }
    }, [id]);

    useEffect(() => {
        setPersonalizaciones((prev) => Array.from({ length: cantidad }, (_, i) => prev[i] ?? ''));
        setModelosSel((prev) => Array.from({ length: cantidad }, (_, i) => prev[i] || prev[prev.length - 1] || modeloBase));
        setActivo((a) => Math.min(a, cantidad - 1));
    }, [cantidad]);

    // Como maximo 3 palabras (2 espacios) en el nombre y no puede ir vacio
    const errorNombre = (texto: string): string | null => {
        const t = texto.trim().replace(/\s+/g, ' ');
        if ((t.match(/ /g) || []).length > 2) return 'El nombre puede tener como máximo 3 palabras';
        return null;
    };

    const cambiarNombre = (i: number, valor: string) => {
        setPersonalizaciones((prev) => prev.map((t, k) => (k === i ? valor : t)));
    };

    const cambiarModelo = (i: number, valor: string) => {
        setModelosSel((prev) => prev.map((m, k) => (k === i ? valor : m)));
        setActivo(i);
    };

    const modelo = modelosSel[activo] || modeloBase;
    const nombreModelo = claveFigura(producto?.modelos?.find((m: any) => m.id === modelo)?.nombre, producto?.nombre);

    // Vista previa en vivo (sin texto sale la bola lisa con adornos, no la foto con 'Ana'): espera 500 ms desde la ultima tecla y pide la imagen a la API
    useEffect(() => {
        const texto = textoActivo.trim();
        if (!producto?.personalizable || !nombreModelo) {
            setVistaPrevia(null);
            setCargandoPrevia(false);
            return;
        }
        setCargandoPrevia(true);
        const espera = setTimeout(() => {
            const base = `${process.env.EXPO_PUBLIC_API_URL || ''}/api/preview`;
            setVistaPrevia(`${base}?modelo=${encodeURIComponent(nombreModelo)}&nombre=${encodeURIComponent(texto)}`);
        }, 500);
        return () => clearTimeout(espera);
    }, [textoActivo, nombreModelo, producto]);

    if (cargando) {
        return (
            <View style={{ flex: 1, backgroundColor: 'transparent' }}>
                <Navbar />
                {botonVolver}
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={tc("#e6c27a")} />
                </View>
            </View>
        );
    }

    // Enlaces guardados de otra campaña: ese producto ya no está en la tienda
    if (!producto) {
        return (
            <View style={{ flex: 1, backgroundColor: 'transparent' }}>
                <Navbar />
                {botonVolver}
                <Text style={{ color: tc('#fff7ea'), fontSize: 16, textAlign: 'center', marginTop: 60, paddingHorizontal: 20 }}>Este producto ya no está a la venta.</Text>
            </View>
        );
    }

    const modeloSeleccionado = producto.modelos?.find((m: any) => m.id === modelo);
    const imagenAMostrar = modeloSeleccionado?.imagen;

    // La personalizacion no se cobra aparte: el precio es el de la bola por la cantidad
    const precioTotal = (producto.precio * cantidad).toFixed(2);

    /**
     * Procesa la adición del producto configurado al carrito.
     * Verifica que el usuario tenga sesión iniciada, construye el objeto de datos
     * con el modelo, color, cantidad y personalización elegida, y lo envía a la API.
     * Muestra notificaciones (Toast) con el resultado de la operación.
     */
    const agregarAlCarrito = async () => {
        try {
            setAgregando(true);
            const { data: { session } } = await supabase.auth.getSession();
            
            if (!session) {
                Toast.show({
                    type: 'error',
                    text1: 'Atención',
                    text2: 'Debes iniciar sesión para añadir productos al carrito.'
                });
                setAgregando(false);
                return;
            }

            // El nombre es opcional, con un maximo de 3 palabras. Si falta, se avisa antes de añadir: la bola sale lisa.
            if (producto.personalizable) {
                const sinTexto: number[] = [];
                for (let i = 0; i < cantidad; i++) {
                    const fallo = errorNombre(personalizaciones[i] || '');
                    if (fallo) {
                        setActivo(i);
                        Toast.show({ type: 'error', text1: cantidad > 1 ? `Bola ${i + 1}: ${fallo}` : fallo });
                        setAgregando(false);
                        return;
                    }
                    if (!(personalizaciones[i] || '').trim()) sinTexto.push(i + 1);
                }
                if (sinTexto.length) {
                    const que = cantidad === 1 ? 'Esta bola no lleva ningún texto'
                        : sinTexto.length === cantidad ? `Las ${cantidad} bolas no llevan ningún texto`
                        : `${sinTexto.length === 1 ? 'La bola' : 'Las bolas'} ${sinTexto.join(', ')} no ${sinTexto.length === 1 ? 'lleva' : 'llevan'} ningún texto`;
                    const varias = sinTexto.length > 1;
                    const sigue = await confirmar(`${que}. ${varias ? 'Se imprimirán lisas' : 'Se imprimirá lisa'}, sin nombre. ¿Quieres añadirla${varias ? 's' : ''} así?`, 'Añadir sin texto', false);
                    if (!sigue) {
                        setActivo(sinTexto[0] - 1);
                        setAgregando(false);
                        return;
                    }
                }
            }

            const apiUrl = `${process.env.EXPO_PUBLIC_API_URL || ''}/api`;
            let fallos = 0;
            // Cada bola es una figura distinta: un elemento del carrito por bola, con su nombre
            for (let i = 0; i < cantidad; i++) {
                const modeloBola = producto.modelos?.find((m: any) => m.id === (modelosSel[i] || modeloBase));
                const itemCarrito = {
                    producto_id: producto.id,
                    modelo_id: modeloBola?.id || modeloBase,
                    modelo: claveFigura(modeloBola?.nombre, producto.nombre) || 'Unico',
                    color: color || 'Unico',
                    personalizacion: (personalizaciones[i] || '').trim() || 'Sin texto',
                    cantidad: 1
                };
                const response = await fetch(`${apiUrl}/carrito`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${session.access_token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(itemCarrito)
                });
                if (!response.ok) fallos++;
            }

            if (fallos === 0) {
                Toast.show({
                    type: 'success',
                    text1: '¡Añadido!',
                    text2: cantidad > 1 ? `${cantidad} bolas añadidas al carrito.` : 'Producto añadido al carrito correctamente.'
                });
            } else {
                Toast.show({
                    type: 'error',
                    text1: 'Error',
                    text2: 'Error al añadir al carrito.'
                });
            }
        } catch (error) {
            Toast.show({
                type: 'error',
                text1: 'Error de red',
                text2: 'No se pudo conectar con el servidor.'
            });
        } finally {
            avisarCarrito();
            setAgregando(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: 'transparent' }}>
            {dialogo}
            <Navbar />
            {botonVolver}
            <View style={{ flex: 1, width: '100%', maxWidth: esHorizontal ? 1200 : 760, alignSelf: 'center', flexDirection: esHorizontal ? 'row' : 'column', padding: esHorizontal ? 20 : 0 }}>
                    <View style={[
                        styles.bloqueImagen,
                        esHorizontal && styles.bloqueImagenHorizontal,
                        !esHorizontal && ({
                            height: Math.round(Math.min(260, Math.max(170, height * 0.28))),
                            aspectRatio: undefined,
                            borderBottomWidth: 1,
                            borderBottomColor: tc('#e3cfa5'),
                        } as any),
                        esHorizontal && { alignSelf: 'flex-start', width: '45%', maxHeight: '100%' } as any,
                    ]}>
                        <Image 
                            source={{ uri: vistaPrevia || imagenAMostrar }} 
                            style={styles.imagenPrincipal} 
                            resizeMode={vistaPrevia || esMovilWeb ? 'contain' : 'cover'}
                            onLoadEnd={() => setCargandoPrevia(false)}
                            onError={() => setVistaPrevia(null)}
                        />
                        {cargandoPrevia && (
                            <View style={{ position: 'absolute', top: 12, right: 12 }}>
                                <ActivityIndicator size="small" color={tc("#3b82f6")} />
                            </View>
                        )}
                    </View>
                    <View style={{ flex: 1, minHeight: 0, backgroundColor: tc('#fbf1de'), borderRadius: esHorizontal ? 20 : 0, marginLeft: esHorizontal ? 24 : 0, padding: esHorizontal ? 20 : 0 }}>
                        <View style={{ paddingHorizontal: esHorizontal ? 0 : 20, paddingTop: 10 }}>
                        <View style={styles.cabeceraInfo}>
                            <Text style={[styles.nombreProducto, esMovilWeb && { fontSize: 19 }]}>{producto.nombre}</Text>
                            <View style={styles.contenedorPrecio}>
                                <PrecioOferta valor={precioTotal} producto={producto} estilo={styles.precioValor} colorAntes={tc("#f1c9c0")} />
                            </View>
                        </View>
                            {producto.descripcion ? (
                                <Text style={[styles.descripcion, { marginTop: 0 }]} numberOfLines={2}>{producto.descripcion}</Text>
                            ) : null}
                        </View>
                        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: esHorizontal ? 0 : 20, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                        <View style={styles.divisor} />
                        <View style={styles.seccionOpciones}>
                            {producto.colores && producto.colores.length === 1 && (
                                <View style={styles.opcionContainer}>
                                    <Text style={styles.tituloOpcion}>Color</Text>
                                    <Text style={{ fontSize: 16, color: '#111827', fontWeight: '600' }}>{producto.colores[0]}</Text>
                                </View>
                            )}
                            {producto.colores && producto.colores.length > 1 && (
                                <View style={styles.opcionContainer}>
                                    <Text style={styles.tituloOpcion}>Color disponible</Text>
                                    <View style={styles.pickerCard}>
                                        <Picker
                                            selectedValue={color}
                                            onValueChange={(val) => setColor(val)}
                                            style={styles.picker}
                                        >
                                            {producto.colores.map((c: string) => (
                                                <Picker.Item key={c} label={c} value={c} />
                                            ))}
                                        </Picker>
                                    </View>
                                </View>
                            )}
                            {Array.from({ length: cantidad }, (_, i) => (
                                <View key={i} style={[styles.opcionContainer, cantidad > 1 && { padding: 12, borderWidth: 1, borderColor: i === activo ? tc('#a52a2a') : tc('#e3cfa5'), borderRadius: 10 }]}>
                                    {cantidad > 1 && <Text style={styles.tituloOpcion}>Bola {i + 1}</Text>}
                                    {producto.modelos && producto.modelos.length > 0 && (
                                        <>
                                            <Text style={styles.tituloOpcion}>Seleccionar Modelo</Text>
                                            <View style={styles.pickerCard}>
                                                <Picker
                                                    selectedValue={modelosSel[i] || modeloBase}
                                                    onValueChange={(val) => cambiarModelo(i, val)}
                                                    style={styles.picker}
                                                >
                                                    {producto.modelos.map((m: any) => (
                                                        <Picker.Item key={m.id} label={m.nombre} value={m.id} />
                                                    ))}
                                                </Picker>
                                            </View>
                                        </>
                                    )}
                                    {producto.personalizable && (
                                        <>
                                            <Text style={[styles.tituloOpcion, { marginTop: 8 }]}>Personalización</Text>
                                            <TextInput
                                                style={styles.inputPersonalizado}
                                                placeholder={cantidad > 1 ? `Nombre de la bola ${i + 1}...` : 'Escribe el nombre o frase aquí...'}
                                                value={personalizaciones[i] ?? ''}
                                                onChangeText={(v) => cambiarNombre(i, v)}
                                                onFocus={() => setActivo(i)}
                                                maxLength={40}
                                                placeholderTextColor="#adb5bd"
                                            />
                                            <Text style={{ color: '#6b7280', fontSize: 12, marginTop: 4 }}>
                                                {(personalizaciones[i] ?? '').trim()
                                                    ? "Solo se imprimen letras, números, espacios y - . '  Máximo 3 palabras."
                                                    : 'Escribe el nombre que llevará la bola. Si lo dejas vacío, saldrá lisa.'}
                                            </Text>
                                            {(personalizaciones[i] ?? '').trim() !== '' && errorNombre(personalizaciones[i] ?? '') && (
                                                <Text style={{ color: tc('#dc2626'), fontSize: 12, marginTop: 2 }}>
                                                    {errorNombre(personalizaciones[i] ?? '')}
                                                </Text>
                                            )}
                                        </>
                                    )}
                                </View>
                            ))}
                        </View>
                        <View style={styles.opcionContainer}>
                            <Text style={styles.tituloOpcion}>Cantidad</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: tc('#e3cfa5'), borderRadius: 12, width: 120, overflow: 'hidden' }}>
                                <TouchableOpacity 
                                    style={{ padding: 15, backgroundColor: tc('#efdfc3') }} 
                                    onPress={() => setCantidad(Math.max(1, cantidad - 1))}
                                >
                                    <Text style={{ fontSize: 18, fontWeight: 'bold' }}>-</Text>
                                </TouchableOpacity>
                                
                                <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 'bold' }}>{cantidad}</Text>
                                
                                <TouchableOpacity 
                                    style={{ padding: 15, backgroundColor: tc('#efdfc3') }} 
                                    onPress={() => setCantidad(cantidad + 1)}
                                >
                                    <Text style={{ fontSize: 18, fontWeight: 'bold' }}>+</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                        <View style={styles.notaPago}>
                            <Text style={styles.textoNota}>
                                Pago en efectivo al recoger o por adelantado al profesorado.
                            </Text>
                        </View>
                        </ScrollView>
                        <View style={{ paddingHorizontal: esHorizontal ? 0 : 20, paddingTop: 10, paddingBottom: esMovilWeb ? insets.bottom + 92 : 10, backgroundColor: tc('#fbf1de'), borderTopWidth: 1, borderTopColor: tc('#e3cfa5') }}>
                        <View style={{ marginTop: 0 }}>
                            <TouchableOpacity 
                                style={[styles.botonCompra, agregando && { opacity: 0.7 }]} 
                                onPress={agregarAlCarrito}
                                disabled={agregando}
                            >
                                <Text style={styles.textoBoton}>
                                    {agregando ? 'Procesando...' : 'Añadir al carrito'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                        </View>
                    </View>
            </View>
        </View>
    );
}