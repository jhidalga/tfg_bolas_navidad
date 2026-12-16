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

/** Devuelve true solo la primera vez. Sirve para no reiniciar la pagina al volver a una lista. */
export function useEsPrimeraVez() {
    const primera = useRef(true);
    useEffect(() => { primera.current = false; }, []);
    return primera;
}
