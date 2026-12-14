import { useEffect, useState } from 'react';
/** Departamentos y cursos que se pueden elegir al registrarse. Se usan también en los filtros del panel. */
export const DEPARTAMENTOS = ['Informática', 'Lengua', 'Educación Física', 'Dibujo', 'Música', 'Religión', 'Cultura Clásica', 'Geografía', 'Tecnología', 'Inglés', 'Matemáticas', 'Física y Química', 'Biología', 'Filosofía'];
const LETRAS = ['A', 'B', 'C', 'D'];
export const GRUPOS: Record<string, string[]> = {
    'ESO': [1, 2, 3, 4].flatMap((n) => LETRAS.map((l) => `${n}º ESO ${l}`)),
    'Bachillerato': [1, 2].flatMap((n) => ['A', 'B'].map((l) => `${n}º Bach ${l}`)),
    'SMR': ['1º SMR', '2º SMR'],
    'DAM': ['1º DAM', '2º DAM'],
};
/** Todos los cursos en una sola lista, en el orden del registro. */
export const TODOS_LOS_CURSOS = Object.values(GRUPOS).flat();

/**
 * Lista de departamentos. Empieza con la de por defecto y la sustituye por la que
 * hay guardada en la base de datos, que se edita desde el panel de administracion.
 */
export function useDepartamentos(): string[] {
    const [lista, setLista] = useState<string[]>(DEPARTAMENTOS);
    useEffect(() => {
        let vivo = true;
        fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/departamentos`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (vivo && Array.isArray(d) && d.length > 0) setLista(d); })
            .catch(() => {});
        return () => { vivo = false; };
    }, []);
    return lista;
}

/**
 * Etapas y cursos. Empieza con los de por defecto y los sustituye por los
 * guardados en la base de datos, que se editan desde el panel de administracion.
 */
export function useGrupos(): { grupos: Record<string, string[]>; todos: string[] } {
    const [grupos, setGrupos] = useState<Record<string, string[]>>(GRUPOS);
    useEffect(() => {
        let vivo = true;
        fetch(`${process.env.EXPO_PUBLIC_API_URL || ''}/api/cursos`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (vivo && d && typeof d === 'object' && Object.keys(d).length > 0) setGrupos(d); })
            .catch(() => {});
        return () => { vivo = false; };
    }, []);
    return { grupos, todos: Object.values(grupos).flat() };
}
