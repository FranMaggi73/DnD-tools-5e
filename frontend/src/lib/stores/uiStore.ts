import { writable } from 'svelte/store';

// Invitaciones sin responder y si su menú está abierto: lo comparten el encabezado y «Mis campañas».
export const pendingInvitations = writable(0);
export const invitationsOpen = writable(false);

/** Vacío muestra el nombre de la aplicación. Un texto traducido se pasa como función, así cambia con el idioma. */
export const headerTitle = writable<string | (() => string)>('');
