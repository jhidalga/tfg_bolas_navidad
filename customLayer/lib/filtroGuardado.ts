import { useEffect, useRef, useState } from 'react';

/**
 * Como useState, pero el valor se guarda al salir de la pantalla y se recupera al volver.
 * Sirve para no perder los filtros al entrar a un pedido y volver atras.
 * En la web se guarda en la pestana del navegador. Si no se puede, queda en memoria.
 */
const memoria: Record<string, any> = {};

const leer = (clave: string, inicial: any) => {
    try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
            const t = window.sessionStorage.getItem('filtro:' + clave);
            if (t !== null) return JSON.parse(t);
        }
    } catch (e) { /* sin almacenamiento */ }
    return clave in memoria ? memoria[clave] : inicial;
};

const guardar = (clave: string, valor: any) => {
    memoria[clave] = valor;
    try {
        if (typeof window !== 'undefined' && window.sessionStorage) window.sessionStorage.setItem('filtro:' + clave, JSON.stringify(valor));
    } catch (e) { /* sin almacenamiento */ }
};

export function useFiltroGuardado<T>(clave: string, inicial: T) {
    const [valor, setValor] = useState<T>(() => leer(clave, inicial) as T);
    useEffect(() => { guardar(clave, valor); }, [clave, valor]);
    return [valor, setValor] as const;
}

/** Quita todos los filtros guardados. Se usa al cambiar de campaña, para no llegar a la otra en la página 5 o con un curso que no tiene. */
export function olvidarFiltros() {
    Object.keys(memoria).forEach(k => delete memoria[k]);
    try {
        Object.keys(window.sessionStorage).filter(k => k.startsWith('filtro:')).forEach(k => window.sessionStorage.removeItem(k));
    } catch (e) { /* sin almacenamiento */ }
}

/** Hace algo cuando cambia uno de esos valores, pero no al entrar en la pantalla. Sirve para volver a la página 1 al filtrar sin perder la página al volver a la lista. */
export function useAlCambiar(hacer: () => void, valores: any[]) {
    const recienLlegado = useRef(true);
    useEffect(() => {
        if (recienLlegado.current) { recienLlegado.current = false; return; }
        hacer();
    }, valores);
}
