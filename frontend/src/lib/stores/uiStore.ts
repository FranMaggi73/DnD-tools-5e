import { writable } from 'svelte/store';

// Invitaciones sin responder y si su menú está abierto: lo comparten el encabezado y «Mis campañas».
export const pendingInvitations = writable(0);
export const invitationsOpen = writable(false);

export const headerTitle = writable<string>('🎲 Grimorio de Aventuras');
