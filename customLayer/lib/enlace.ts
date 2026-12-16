import { Platform } from 'react-native';

/**
 * Convierte un boton en un enlace de verdad en la web, para poder abrirlo en otra
 * pestana con el clic derecho o con Ctrl + clic. Un clic normal navega dentro de la
 * app como antes. En el movil solo ejecuta la accion.
 */
export const aEnlace = (ruta: string | null | undefined, accion?: (e?: any) => void): any => {
    if (Platform.OS !== 'web' || !ruta) return accion ? { onPress: accion } : {};
    return {
        href: ruta,
        onPress: (e: any) => {
            // Con Ctrl, Cmd, Shift o la rueda, el navegador abre la pestana nueva
            if (e && (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1)) return;
            e?.preventDefault?.();
            accion?.(e);
        },
    };
};
