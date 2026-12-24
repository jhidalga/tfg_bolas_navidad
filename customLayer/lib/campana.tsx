import { ComponentType, createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Toast from 'react-native-toast-message';
import { supabase } from './supabase';
import { olvidarFiltros } from './filtroGuardado';
import type { NombreTema } from './tema';

/**
 * Campañas: Navidad 2026, San Valentín 2027... Cada una tiene sus pedidos, su hoja de gastos y sus productos.
 * En la tienda solo hay una. El panel enseña esa, y con el desplegable de arriba se puede mirar cualquier otra.
 */
export type Campana = {
    id: number; nombre: string; tema: NombreTema; activa: boolean; abierta_en: string | null;
    productos: number; productos_visibles: number; sin_coste: number;
    pedidos: number; figuras: number; cobrado: number; por_cobrar: number;
};

/** tienda: la que ven los alumnos. preparando: creada y sin abrir. antigua: ya estuvo en la tienda. */
export const situacion = (c: Campana) => (c.activa ? 'tienda' : c.abierta_en ? 'antigua' : 'preparando');

const CLAVE = 'campana_vista';
const leerVista = (): number | null => {
    try { return Number(window.sessionStorage.getItem(CLAVE)) || null; } catch { return null; }
};

type Contexto = {
    campanas: Campana[];
    /** La que se está mirando. Null mientras se carga la lista. */
    vista: Campana | null;
    /** Id elegido en el desplegable. Null si es la de la tienda. */
    elegida: number | null;
    ver: (id: number | null) => void;
    recargar: () => Promise<void>;
    /** Añade a una ruta de la API la campaña que se está mirando. */
    conCampana: (ruta: string) => string;
};

const CampanaContexto = createContext<Contexto>({
    campanas: [], vista: null, elegida: null, ver: () => {}, recargar: async () => {}, conCampana: (r) => r,
});

export const useCampana = () => useContext(CampanaContexto);

export function ProveedorCampana({ children }: { children: ReactNode }) {
    const [campanas, setCampanas] = useState<Campana[]>([]);
    const [elegida, setElegida] = useState<number | null>(leerVista);

    const ver = useCallback((id: number | null) => {
        try {
            if (id) window.sessionStorage.setItem(CLAVE, String(id));
            else window.sessionStorage.removeItem(CLAVE);
        } catch { /* sin almacenamiento */ }
        olvidarFiltros();
        setElegida(id);
    }, []);

    const recargar = useCallback(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        try {
            const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/admin/campanas`, { headers: { Authorization: `Bearer ${session.access_token}` } });
            if (!res.ok) throw new Error('fallo');
            const lista: Campana[] = await res.json();
            setCampanas(lista);
            // Si la elegida ya no existe, o ahora es la de la tienda, se vuelve a la de la tienda
            const guardada = leerVista();
            if (guardada && !lista.some(c => c.id === guardada && !c.activa)) ver(null);
        } catch {
            Toast.show({ type: 'error', text1: 'No se pudieron cargar las campañas', text2: 'Recarga la página.' });
        }
    }, [ver]);

    useEffect(() => { recargar(); }, [recargar]);

    const vista = campanas.find(c => (elegida ? c.id === elegida : c.activa)) || null;

    // Siempre se pide la campaña que dice la barra. Así, si otro admin abre una nueva con esta pantalla puesta, no se mezclan.
    const id = useRef<number | null>(null);
    id.current = elegida ?? vista?.id ?? null;
    const conCampana = useCallback((ruta: string) => (id.current ? `${ruta}${ruta.includes('?') ? '&' : '?'}campana=${id.current}` : ruta), []);

    const valor = useMemo<Contexto>(() => ({ campanas, vista, elegida, ver, recargar, conCampana }), [campanas, vista, elegida, ver, recargar, conCampana]);

    return <CampanaContexto.Provider value={valor}>{children}</CampanaContexto.Provider>;
}

/** Vuelve a montar la pantalla al cambiar de campaña: carga los datos de la nueva y no arrastra nada de la anterior, tampoco lo marcado para borrar. */
export function porCampana(Pantalla: ComponentType) {
    return function PantallaDeCampana() {
        const { elegida } = useCampana();
        return <Pantalla key={elegida ?? 'tienda'} />;
    };
}

/** Nombre para un fichero: "San Valentín 2027" pasa a "san_valentin_2027". */
export const paraFichero = (c: Campana | null) =>
    c ? '_' + c.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_') : '';
