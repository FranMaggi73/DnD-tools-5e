import type { Translation } from '../../types';
import type en from '../en/errors';

export default {
  signIn: 'Iniciá sesión para continuar.',
  missing: 'El registro no existe o fue eliminado.',
  ownerOnly: 'Solo el dueño o el DM pueden editar.',
  permission: 'No tenés permiso para hacer eso.',
  network: 'No se pudo conectar. Revisá tu internet y volvé a intentar.',
  unknown: 'Hubo un error inesperado.'
} satisfies Translation<typeof en>;
