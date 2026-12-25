import { startLocale } from '$lib/i18n';

export const ssr = false;
export const prerender = false;

// Los textos tienen que estar antes de dibujar cualquier pantalla.
export const load = () => startLocale();
